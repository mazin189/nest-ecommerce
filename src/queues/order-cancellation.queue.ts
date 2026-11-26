import { Queue } from "bullmq";

export const orderCancellationQueue  = new Queue('order-cancellation', {
  connection: {
    host: 'localhost',
    port: 6379,
  },
});