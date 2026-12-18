import { sessionPayload } from "../utils/tenant";

export default defineEventHandler((event) => sessionPayload(event));
