/** Single source of the Qudito version string, surfaced in machine-readable places that advertise
 *  the generator (RSS `<generator>`, the SEO `<meta name="generator">`, etc.). Bump on release. */
export const QUDITO_VERSION = '1.0'

/** WordPress-style generator URL, e.g. `https://qudito.com/?v=1.0`. */
export const GENERATOR_URL = `https://qudito.com/?v=${QUDITO_VERSION}`
