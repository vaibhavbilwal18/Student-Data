const asyncHandler = require('../middleware/asyncHandler');
const studentService = require('../services/studentService');

const createStudent = asyncHandler(async (req, res) => {
  const student = await studentService.createStudent(req.body);

  res.status(201).json({
    success: true,
    message: 'Student created successfully',
    data: student
  });
});

const getStudents = asyncHandler(async (req, res) => {
  const result = await studentService.getStudents(req.query);

  res.status(200).json({
    success: true,
    message: 'Students fetched successfully',
    data: result.data,
    pagination: result.pagination
  });
});

const getStudentById = asyncHandler(async (req, res) => {
  const student = await studentService.getStudentById(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Student fetched successfully',
    data: student
  });
});

const updateStudent = asyncHandler(async (req, res) => {
  const student = await studentService.updateStudent(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: 'Student updated successfully',
    data: student
  });
});

const deleteStudent = asyncHandler(async (req, res) => {
  await studentService.deleteStudent(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Student deleted successfully'
  });
});

module.exports = {
  createStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent
};
