import { Router, Request, Response } from 'express';
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { SealService } from '../services/sealService.js';
import { WalrusService } from '../services/walrusService.js';
import { EncryptRequestBody, EncryptApiResponse } from '../types/index.js';

export function createEncryptRouter(
  sealService: SealService,
  walrusService: WalrusService,
  defaultPackageId: string,
  suiPrivateKey?: string // Opsiyonel: Private key
): Router {
  const router = Router();

  router.post('/encrypt', async (req: Request, res: Response) => {
    try {
      const body: EncryptRequestBody = req.body;

      // Validation - Data kontrolü
      if (!body.data) {
        return res.status(400).json({
          success: false,
          message: 'Data is required (base64 encoded string)',
        } as EncryptApiResponse);
      }

      // Validation - Policy Object ID kontrolü
      if (!body.policyObjectId) {
        return res.status(400).json({
          success: false,
          message: 'policyObjectId is required (Allowlist or Subscription object ID)',
        } as EncryptApiResponse);
      }

      // Base64 string'i Uint8Array'e çevir
      const dataBuffer = Buffer.from(body.data, 'base64');
      const data = new Uint8Array(dataBuffer);

      // Package ID (body'den veya env'den default değer)
      const packageId = body.packageId || defaultPackageId;

      // 1. Seal ile şifrele
      const encryptResult = await sealService.encrypt({
        data,
        policyObjectId: body.policyObjectId,
        packageId,
      });

      // 2. Walrus'a yükle
      const uploadResult = await walrusService.uploadBlob(encryptResult.encryptedData);

      // 3. Otomatik publish (eğer istenirse ve capId varsa)
      let publishTxDigest: string | undefined;
      
      // Debug log ekle
      console.log('🔍 Publish check:', { 
        autoPublish: body.autoPublish, 
        capId: body.capId, 
        hasPrivateKey: !!suiPrivateKey 
      });
      
      if (body.autoPublish && body.capId && suiPrivateKey) {
        try {
          console.log('✅ Attempting to publish blob to blockchain...');
          
          // Keypair oluştur - Sui private key formatını destekle
          let keypair: Ed25519Keypair;
          try {
            if (suiPrivateKey.startsWith('suiprivkey1')) {
              // Sui export formatını decode et
              const { secretKey } = decodeSuiPrivateKey(suiPrivateKey);
              keypair = Ed25519Keypair.fromSecretKey(secretKey);
            } else if (suiPrivateKey.startsWith('0x')) {
              // Hex formatı
              const privateKeyBytes = Buffer.from(suiPrivateKey.replace('0x', ''), 'hex');
              keypair = Ed25519Keypair.fromSecretKey(privateKeyBytes);
            } else {
              throw new Error('Unsupported private key format. Use suiprivkey1... or 0x...');
            }
          } catch (parseError: any) {
            throw new Error(`Failed to parse private key: ${parseError.message}`);
          }

          // Transaction oluştur
          const tx = new Transaction();
          tx.moveCall({
            target: `${packageId}::allowlist::publish_entry`,
            arguments: [
              tx.object(body.policyObjectId),
              tx.object(body.capId),
              tx.pure.string(uploadResult.blobId),
            ],
          });

          tx.setGasBudget(100000000);

          // İmzala ve gönder (SDK ile birlikte)
          const result = await sealService.getSuiClient().signAndExecuteTransaction({
            transaction: tx,
            signer: keypair,
            options: { showEffects: true },
          });

          publishTxDigest = result.digest;
          console.log('✅ Blob published to blockchain:', publishTxDigest);
        } catch (publishError: any) {
          console.error('⚠️ Publish error (continuing anyway):', publishError.message);
          console.error('⚠️ Full error:', publishError);
          // Publish hatası olsa bile response döndür (encrypt başarılı)
        }
      } else {
        console.log('⚠️ Publish skipped:', {
          autoPublish: body.autoPublish,
          hasCapId: !!body.capId,
          hasPrivateKey: !!suiPrivateKey
        });
      }
      

      // 4. Başarılı response döndür
      const response: EncryptApiResponse = {
        success: true,
        id: encryptResult.id,
        blobId: uploadResult.blobId,
        encryptedBlobUrl: walrusService.getBlobUrl(uploadResult.blobId),
        publishTxDigest, // Blockchain transaction digest
        message: publishTxDigest 
          ? 'File encrypted, uploaded, and published to blockchain successfully'
          : 'File encrypted and uploaded successfully',
      };

      res.json(response);
    } catch (error: any) {
      console.error('Encrypt error:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Encryption failed',
      } as EncryptApiResponse);
    }
  });

  return router;
}