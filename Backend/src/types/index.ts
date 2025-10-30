export interface EncryptRequestBody {
  data: string; // Base64 encoded string
  policyObjectId: string; // Allowlist veya Subscription object ID
  packageId?: string; // Opsiyonel, env'den alınabilir
  capId?: string; // Cap Object ID (publish için gerekli) - OPSİYONEL
  autoPublish?: boolean; // Otomatik publish yapılsın mı? - OPSİYONEL
}
  
export interface EncryptApiResponse {
  success: boolean;
  id: string; // Encryption ID
  blobId?: string; // Walrus blob ID
  encryptedBlobUrl?: string; // Blob'un indirme URL'i
  publishTxDigest?: string; // Blockchain transaction digest - YENİ EKLENEN
  message: string;
}
export interface DecryptRequestBody {
  blobId: string;          // Walrus blob ID
  policyObjectId: string;  // Allowlist Object ID
  packageId?: string;      // Opsiyonel: .env'deki PACKAGE_ID kullanılabilir
}

export interface DecryptApiResponse {
  success: boolean;
  contentType: string;     // Tahmini içerik tipi (varsayılan: application/octet-stream)
  dataBase64: string;      // Decrypt edilmiş verinin base64 hali
  message: string;
}