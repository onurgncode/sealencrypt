import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { SealService } from './services/sealService.js';
import { WalrusService } from './services/walrusService.js';
import { createEncryptRouter } from './routes/encrypt.js';
import { createDecryptRouter } from './routes/decrypt.js';

// Environment variables yükle
dotenv.config();

// Hata yakalama (import'lardan SONRA)
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware'ler
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Environment variables kontrolü
const requiredEnvVars = [
  'SUI_RPC_URL',
  'PACKAGE_ID',
  'SEAL_SERVER_OBJECT_ID_1',
  'SEAL_SERVER_OBJECT_ID_2',
];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    console.error(`❌ Missing required environment variable: ${envVar}`);
    process.exit(1);
  }
}

// Services oluştur
const sealService = new SealService(
  [
    process.env.SEAL_SERVER_OBJECT_ID_1!,
    process.env.SEAL_SERVER_OBJECT_ID_2!,
  ],
  process.env.SUI_RPC_URL!
);

const walrusService = new WalrusService(
  process.env.WALRUS_PUBLISHER_URL || '/publisher1/v1',
  process.env.WALRUS_AGGREGATOR_URL || '/aggregator1/v1',
  parseInt(process.env.WALRUS_EPOCHS || '1')
);

// Routes
app.use('/api', createEncryptRouter(
  sealService,
  walrusService,
  process.env.PACKAGE_ID!,
  process.env.SUI_PRIVATE_KEY // ← Private key'i geçir
));

app.use('/api', createDecryptRouter(
  sealService,
  walrusService,
  process.env.PACKAGE_ID!
));
// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Seal Encryption API is running',
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

// Server başlat
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📝 Encrypt endpoint: POST http://localhost:${PORT}/api/encrypt`);
  console.log(`📝  Health check: GET http://localhost:${PORT}/api/decrypt`);
  console.log(`❤️  Health check: GET http://localhost:${PORT}/health`);
  
});