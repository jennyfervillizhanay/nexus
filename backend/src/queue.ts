import { Queue } from 'bullmq';
const url = new URL(process.env.REDIS_URL || 'redis://127.0.0.1:6395');
export const redis = {
  host: url.hostname,
  port: Number(url.port || 6379),
  password: url.password || undefined,
  maxRetriesPerRequest: null,
};
export const queueName = process.env.QUEUE_NAME || 'nexus-jobs';
export const queue = new Queue(queueName, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: 100,
    removeOnFail: 100,
  },
});
