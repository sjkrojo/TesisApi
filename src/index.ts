import { createServer } from "./server";
import config from "./config";

const server = createServer();

server.listen(config.port, "0.0.0.0", () => {
  console.log(`API running on ${config.port}`);
});
