function notFoundHandler(req, res) {
  res.status(404).json({ message: "Route not found" });
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  if (err.name === "MulterError") {
    statusCode = 400;
  }
  if (err.message === "Only image uploads are allowed") {
    statusCode = 400;
  }

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    message: err.message || "Internal server error",
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
