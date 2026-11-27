import { Queue } from "bullmq";
import 'dotenv/config';

const redis = new URL(process.env.REDIS_URL!)

export const orderCancellationQueue  = new Queue('order-cancellation', {
  connection: {
    host: redis.hostname,
    port: Number(redis.port),
  },
});