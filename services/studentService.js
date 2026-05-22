const pool = require('../config/db');
const AppError = require('../utils/AppError');

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseId = (id) => {
  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    throw new AppError('Invalid student id', 400);
  }
  return parsedId;
};

const validateStudentPayload = ({ name, email, age, marks = [] }) => {
  if (!name || !String(name).trim()) {
    throw new AppError('Student name is required', 400);
  }

  if (!email || !emailRegex.test(String(email).trim())) {
    throw new AppError('Valid student email is required', 400);
  }

  const parsedAge = Number(age);
  if (!Number.isInteger(parsedAge) || parsedAge <= 0) {
    throw new AppError('Valid student age is required', 400);
  }

  if (!Array.isArray(marks)) {
    throw new AppError('Marks must be an array', 400);
  }

  marks.forEach((mark, index) => {
    if (!mark.subject || !String(mark.subject).trim()) {
      throw new AppError(`Subject is required for marks row ${index + 1}`, 400);
    }

    const parsedMarks = Number(mark.marks);
    if (!Number.isInteger(parsedMarks) || parsedMarks < 0 || parsedMarks > 100) {
      throw new AppError(`Marks must be a number between 0 and 100 for row ${index + 1}`, 400);
    }
  });

  return {
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    age: parsedAge,
    marks: marks.map((mark) => ({
      subject: String(mark.subject).trim(),
      marks: Number(mark.marks)
    }))
  };
};

const mapUniqueError = (error) => {
  if (error.code === '23505') {
    throw new AppError('A student with this email already exists', 409);
  }
  throw error;
};

const insertMarks = async (client, studentId, marks) => {
  if (!marks.length) {
    return [];
  }

  const values = [];
  const placeholders = marks.map((mark, index) => {
    const baseIndex = index * 3;
    values.push(studentId, mark.subject, mark.marks);
    return `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3})`;
  });

  const result = await client.query(
    `INSERT INTO marks (student_id, subject, marks)
     VALUES ${placeholders.join(', ')}
     RETURNING id, subject, marks`,
    values
  );

  return result.rows;
};

const createStudent = async (payload) => {
  const studentData = validateStudentPayload(payload);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const studentResult = await client.query(
      `INSERT INTO students (name, email, age)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, age`,
      [studentData.name, studentData.email, studentData.age]
    );

    const marks = await insertMarks(client, studentResult.rows[0].id, studentData.marks);

    await client.query('COMMIT');

    return {
      ...studentResult.rows[0],
      marks
    };
  } catch (error) {
    await client.query('ROLLBACK');
    mapUniqueError(error);
  } finally {
    client.release();
  }
};

const getStudents = async ({ page = 1, limit = 5 }) => {
  const currentPage = Number(page);
  const currentLimit = Number(limit);

  if (!Number.isInteger(currentPage) || currentPage <= 0) {
    throw new AppError('Page must be a positive number', 400);
  }

  if (!Number.isInteger(currentLimit) || currentLimit <= 0 || currentLimit > 100) {
    throw new AppError('Limit must be a positive number up to 100', 400);
  }

  const offset = (currentPage - 1) * currentLimit;

  const [studentsResult, countResult] = await Promise.all([
    pool.query(
      `SELECT id, name, email, age
       FROM students
       ORDER BY id DESC
       LIMIT $1 OFFSET $2`,
      [currentLimit, offset]
    ),
    pool.query('SELECT COUNT(*)::int AS total FROM students')
  ]);

  const totalRecords = countResult.rows[0].total;
  const totalPages = Math.ceil(totalRecords / currentLimit);

  return {
    data: studentsResult.rows,
    pagination: {
      totalRecords,
      totalPages,
      currentPage,
      limit: currentLimit,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1
    }
  };
};

const getStudentById = async (id) => {
  const studentId = parseId(id);

  const result = await pool.query(
    `SELECT
       s.id,
       s.name,
       s.email,
       s.age,
       COALESCE(
         json_agg(
           json_build_object('id', m.id, 'subject', m.subject, 'marks', m.marks)
           ORDER BY m.id
         ) FILTER (WHERE m.id IS NOT NULL),
         '[]'
       ) AS marks
     FROM students s
     LEFT JOIN marks m ON m.student_id = s.id
     WHERE s.id = $1
     GROUP BY s.id`,
    [studentId]
  );

  if (!result.rows.length) {
    throw new AppError('Student not found', 404);
  }

  return result.rows[0];
};

const updateStudent = async (id, payload) => {
  const studentId = parseId(id);
  const studentData = validateStudentPayload(payload);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const studentResult = await client.query(
      `UPDATE students
       SET name = $1, email = $2, age = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, name, email, age`,
      [studentData.name, studentData.email, studentData.age, studentId]
    );

    if (!studentResult.rows.length) {
      throw new AppError('Student not found', 404);
    }

    await client.query('DELETE FROM marks WHERE student_id = $1', [studentId]);
    const marks = await insertMarks(client, studentId, studentData.marks);

    await client.query('COMMIT');

    return {
      ...studentResult.rows[0],
      marks
    };
  } catch (error) {
    await client.query('ROLLBACK');
    mapUniqueError(error);
  } finally {
    client.release();
  }
};

const deleteStudent = async (id) => {
  const studentId = parseId(id);

  const result = await pool.query('DELETE FROM students WHERE id = $1 RETURNING id', [studentId]);

  if (!result.rows.length) {
    throw new AppError('Student not found', 404);
  }
};

module.exports = {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent
};
