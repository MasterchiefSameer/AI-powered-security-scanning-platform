const REDACTION_PATTERNS = [
  // PEM private keys
  {
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replace: '[REDACTED_PRIVATE_KEY]',
  },
  // Database / service connection strings with embedded credentials
  {
    regex: /\b((?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|redis|amqp):\/\/)([^:\s/@]+:[^@\s/@]+)@/gi,
    replace: '$1[REDACTED]@',
  },
  // Authorization Bearer tokens
  {
    regex: /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi,
    replace: '$1[REDACTED]',
  },
  // Known API key / token prefixes
  {
    regex: /\b(?:sk-[A-Za-z0-9_-]{10,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[0-9A-Za-z]{20,}|xox[baprs]-[0-9A-Za-z-]+|AKIA[0-9A-Z]{16})\b/g,
    replace: '[REDACTED]',
  },
  // JWTs (header.payload.signature)
  {
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
    replace: '[REDACTED]',
  },
  // Hardcoded password / secret / key / token assignments
  {
    regex: /\b((?:password|passwd|pwd|secret|api_?key|access_?token|auth_?token|private_?key|jwt_?secret)\s*[:=]\s*(['"`]))([^'"`\r\n]+)(\2)/gi,
    replace: '$1[REDACTED]$4',
  },
];

/**
 * Mask credentials, tokens, private keys, and DB connection strings before sending code to an LLM.
 */
export function redactSecrets(input) {
  if (!input || typeof input !== 'string') {
    return '';
  }

  let output = input;
  for (const { regex, replace } of REDACTION_PATTERNS) {
    output = output.replace(regex, replace);
  }
  return output;
}
