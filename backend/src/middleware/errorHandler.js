/** Centralised error handler — translates thrown errors to JSON responses */
export function errorHandler(err, req, res, _next) {
  const status = err.status ?? err.statusCode ?? 500;
  const message = err.message ?? 'Internal server error';

  if (status >= 500) {
    console.error(`[ERROR] ${req.method} ${req.path}`, err);
  }

  // Validation errors from express-validator
  if (err.type === 'validation') {
    return res.status(400).json({ error: 'Validation failed', details: err.errors });
  }

  res.status(status).json({ error: message, code: err.code });
}

export function createError(status, message, code) {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  return e;
}
