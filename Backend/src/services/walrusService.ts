export interface WalrusUploadResponse {
    blobId: string;
    status: 'newlyCreated' | 'alreadyCertified';
    endEpoch?: string;
    objectId?: string;
  }
  
  export class WalrusService {
    private publisherUrl: string;
    private aggregatorUrl: string;
    private epochs: number;
  
    constructor(publisherUrl: string, aggregatorUrl: string, epochs: number = 1) {
      this.publisherUrl = publisherUrl;
      this.aggregatorUrl = aggregatorUrl;
      this.epochs = epochs;
    }
  
    /**
     * Şifrelenmiş blob'u Walrus'a yükle
     */
    async uploadBlob(encryptedData: Uint8Array): Promise<WalrusUploadResponse> {
      const url = `${this.publisherUrl}/blobs?epochs=${this.epochs}`;
      
      const response = await fetch(url, {
        method: 'PUT',
        body: encryptedData,
        headers: {
          'Content-Type': 'application/octet-stream',
        },
      });
  
      if (!response.ok) {
        throw new Error(`Walrus upload failed: ${response.statusText}`);
      }
  
      const storageInfo = await response.json();
  
      // Response format kontrolü
      if ('alreadyCertified' in storageInfo) {
        return {
          blobId: storageInfo.alreadyCertified.blobId,
          status: 'alreadyCertified',
          endEpoch: storageInfo.alreadyCertified.endEpoch,
        };
      } else if ('newlyCreated' in storageInfo) {
        return {
          blobId: storageInfo.newlyCreated.blobObject.blobId,
          status: 'newlyCreated',
          endEpoch: storageInfo.newlyCreated.blobObject.storage.endEpoch,
          objectId: storageInfo.newlyCreated.blobObject.id,
        };
      } else {
        throw new Error('Unexpected Walrus response format');
      }
    }
  
    /**
     * Blob URL'ini döndür
     */
    getBlobUrl(blobId: string): string {
      return `${this.aggregatorUrl}/blobs/${blobId}`;
    }
  }