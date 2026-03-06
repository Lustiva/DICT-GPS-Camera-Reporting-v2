const { validationResult } = require("express-validator");

function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array();
    const firstMessage = details[0]?.msg || "Validation failed";
    return res.status(400).json({
      message: firstMessage,
      errors: details,
    });
  }
  next();
}

module.exports = validateRequest;
