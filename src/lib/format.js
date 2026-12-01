const pad = (value) => String(value).padStart(2, "0");

/**
 * @param {Date} date
 * @returns {string}
 */
export function clock(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * @param {Date} date
 * @returns {string}
 */
export function fullStamp(date) {
  const day = date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return `${day} at ${clock(date)}`;
}

/**
 * @param {Date} date
 * @returns {string}
 */
export function shortStamp(date) {
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * @param {string} value
 * @returns {Date}
 */
export function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}
