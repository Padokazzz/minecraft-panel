import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';

import { authRoutes } from '@/routes/auth';
import { serverRoutes } from '@/routes/server';
import { connectSSH } from '@/services/sshService';
import { logger } from '@/utils/logger';

const fastify = Fastify({
  logger: false,
});

const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').trim();

fastify.register(cors, {
    origin: frontendUrl,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
});

fastify.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
});

fastify.register(cookie);
fastify.register(websocket);

fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute'
});

if (process.env.PANEL_READ_ONLY === '1') {
    fastify.addHook('onRequest', async (request, reply) => {
        if (request.method === 'POST' && request.url.startsWith('/api/server/')) {
            return reply.code(403).send({ error: 'Prévia local somente para leitura' });
        }
    });
}

fastify.register(authRoutes, { prefix: '/api/auth' });
fastify.register(serverRoutes, { prefix: '/api/server' });

fastify.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
});

const start = async () => {
    try{
        try {
            await connectSSH();
        } catch (sshError) {
            logger.warn('SSH connection failed - server commands will be unavailable');
        }

        const port = parseInt(process.env.PORT || '3001');
        await fastify.listen({port, host: process.env.PANEL_HOST || '0.0.0.0'});

        logger.info(`Server running on port ${port}`);
        logger.info(`CORS origin: ${frontendUrl}`);
        logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
    } catch (err) {
        logger.error('Error starting server:', err);
        process.exit(1);
    }
}

start();
