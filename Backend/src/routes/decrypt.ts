import { Router, Request, Response } from 'express';
import { Transaction } from '@mysten/sui/transactions';
import { fromHex } from '@mysten/sui/utils';
import { EncryptedObject, SealClient, NoAccessError } from '@mysten/seal';
import { SealService } from '../services/sealService.js';
import { WalrusService } from '../services/walrusService.js';
import { DecryptRequestBody, DecryptApiResponse } from '../types/index.js';

export function createDecryptRouter(
  sealService: SealService,
  walrusService: WalrusService,
  defaultPackageId: string
): Router {
  const router = Router();

  router.post('/decrypt', async (req: Request, res: Response) => {
    try {
      const body: DecryptRequestBody = req.body;

      // 1) Validasyon
      if (!body.blobId || !body.policyObjectId) {
        return res.status(400).json({
          success: false,
          message: 'blobId ve policyObjectId zorunludur',
        } as DecryptApiResponse);
      }
      const packageId = body.packageId || defaultPackageId;

      // 2) Walrus’tan şifreli blob’u indir
      const baseUrl = process.env.WALRUS_AGGREGATOR_URL || '/aggregator1/v1';
      const blobUrl = `${baseUrl.replace(/\/+$/, '')}/blobs/${body.blobId}`;
      const resp = await fetch(blobUrl);
      if (!resp.ok) {
        return res.status(502).json({
          success: false,
          message: 'Walrus’tan blob indirilemedi',
        } as DecryptApiResponse);
      }
      const encryptedBuf = new Uint8Array(await resp.arrayBuffer());

      // 3) EncryptedObject içinden id’yi çıkar
      const fullIdHex = EncryptedObject.parse(encryptedBuf).id; // hex string

      // 4) seal_approve için transaction hazırla
      const idBytes = fromHex(fullIdHex); // vector<u8>
      const tx = new Transaction();
      tx.moveCall({
        target: `${packageId}::allowlist::seal_approve`,
        arguments: [
          tx.pure.vector('u8', Array.from(idBytes)),
          tx.object(body.policyObjectId),
        ],
      });

      // 5) onlyTransactionKind bytes üret
      const txBytes = await tx.build({
        client: sealService.getSuiClient(),
        onlyTransactionKind: true,
      });

      // 6) Her istek için taze SealClient oluştur (eşik: 2)
      const sealClient = new SealClient({
        suiClient: sealService.getSuiClient(),
        serverConfigs: [
          { objectId: process.env.SEAL_SERVER_OBJECT_ID_1!, weight: 1 },
          { objectId: process.env.SEAL_SERVER_OBJECT_ID_2!, weight: 1 },
        ],
        verifyKeyServers: false,
      });

      await sealClient.fetchKeys({
        ids: [fullIdHex],
        txBytes,
        threshold: 2,
      });

      // 7) Decrypt
      const decrypted = await sealClient.decrypt({
        data: encryptedBuf,
        txBytes,
      });

      // İçerik tipi tahmini (Walrus meta yoksa)
      const contentType = 'application/octet-stream';
      const dataBase64 = Buffer.from(decrypted).toString('base64');

      const result: DecryptApiResponse = {
        success: true,
        contentType,
        dataBase64,
        message: 'Decrypt başarılı',
      };
      res.json(result);
    } catch (err: any) {
      const msg =
        err instanceof NoAccessError
          ? 'Erişim yok (allowlist kontrolü başarısız)'
          : (err?.message || 'Decrypt başarısız');
      console.error('Decrypt error:', err);
      res.status(500).json({
        success: false,
        contentType: 'application/octet-stream',
        dataBase64: '',
        message: msg,
      } as DecryptApiResponse);
    }
  });

  return router;
}