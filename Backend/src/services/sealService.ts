import { SealClient } from '@mysten/seal';
import { SuiClient } from '@mysten/sui/client';  // getFullnodeUrl kaldırıldı
import { fromHex, toHex } from '@mysten/sui/utils';

export interface EncryptRequest {
  data: Uint8Array; // Şifrelenecek dosya/data
  policyObjectId: string; // Allowlist veya Subscription object ID
  packageId: string; // Move package ID
}

export interface EncryptResponse {
  encryptedData: Uint8Array; // Şifrelenmiş data
  blobId: string; // Walrus blob ID (opsiyonel)
  id: string; // Encryption ID (Move chain'de kullanılacak)
}

export class SealService {
  private client: SealClient;
  private suiClient: SuiClient;

  constructor(
    serverObjectIds: string[],
    suiRpcUrl: string
  ) {
    // Sui client oluştur
    this.suiClient = new SuiClient({ url: suiRpcUrl });

    // Seal client oluştur
    this.client = new SealClient({
      suiClient: this.suiClient,
      serverConfigs: serverObjectIds.map((id) => ({
        objectId: id,
        weight: 1,
      })),
      verifyKeyServers: false,
    });
  }

  /**
   * Data'yı Seal ile şifrele
   */
  async encrypt(request: EncryptRequest): Promise<EncryptResponse> {
    // Random nonce oluştur (her şifreleme için benzersiz ID)
    const nonce = crypto.getRandomValues(new Uint8Array(5));
    
    // Policy object ID'yi hex'ten bytes'a çevir
    const policyObjectBytes = fromHex(request.policyObjectId);
    
    // Encryption ID = policyObjectId + nonce
    const id = toHex(new Uint8Array([...policyObjectBytes, ...nonce]));

    // Seal ile şifrele
    const { encryptedObject: encryptedBytes } = await this.client.encrypt({
      threshold: 2, // 2 sunucudan key alınacak
      packageId: request.packageId,
      id,
      data: request.data,
    });

    return {
      encryptedData: encryptedBytes,
      id,
    };
  }

  /**
   * Sui client'ı döndür (Move chain işlemleri için)
   */
  getSuiClient(): SuiClient {
    return this.suiClient;
  }
}