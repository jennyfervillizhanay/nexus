if (process.argv[2] === 'worker') {
  const { Queue } = await import('bullmq');
  const url = new URL(process.env.REDIS_URL);
  const queue = new Queue(process.env.QUEUE_NAME || 'nexus-jobs', {
    connection: { host: url.hostname, port: Number(url.port), maxRetriesPerRequest: 1 },
  });
  const redis = await queue.client;
  const stamp = await redis.get(queue.toKey('worker-heartbeat'));
  await queue.close();
  if (!stamp || Date.now() - Number(stamp) > 30000) process.exit(1);
} else {
  const response = await fetch(process.argv[2] || 'http://127.0.0.1:8095/api/health');
  if (!response.ok) process.exit(1);
}
