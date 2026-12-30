// Where the benchmark scripts send their calls: the deployed site's own API, or API_BASE for another copy.
export const API_BASE = process.env.API_BASE ?? 'https://repointel-rho.vercel.app/api';
