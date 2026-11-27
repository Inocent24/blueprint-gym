import { config } from './config';
import { createApp } from './app';

// HOST defaults to loopback (dev: phones reach the API through the Vite dev proxy, never directly).
// Production sets HOST=0.0.0.0, and every /api request must then carry the shared X-Proxy-Secret.
createApp().listen(config.port, config.host, () => console.log(`Blueprint Gym API on http://${config.host}:${config.port}`));
