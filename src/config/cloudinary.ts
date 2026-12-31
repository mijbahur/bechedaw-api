import { createHash, randomUUID } from 'node:crypto';
import { ApiError } from '../shared/api-error.ts';
import { env } from './env.ts';

export type UploadKind = 'document' | 'listing' | 'profile';
export type CloudinaryResourceType = 'image' | 'raw';
export type CloudinaryUploadType = 'authenticated' | 'upload';

export type SignedUpload = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  type: CloudinaryUploadType;
  resourceType: CloudinaryResourceType;
};

function getCloudinaryCredentials() {
  const folder = env.CLOUDINARY_FOLDER.replace(/^\/+|\/+$/g, '');
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET ||
    !/^[a-zA-Z0-9/_-]+$/.test(folder) ||
    folder.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new ApiError(
      500,
      'INTERNAL',
      'Cloudinary uploads are not configured on the server.',
    );
  }

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder,
  };
}

export function getUserUploadKey(userId: string) {
  return createHash('sha256').update(userId).digest('hex').slice(0, 24);
}

export function validateProfileImageUrl(userId: string, value: string) {
  const { cloudName } = getCloudinaryCredentials();
  const uploadKey = getUserUploadKey(userId);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw ApiError.badRequest('The profile image URL is invalid.');
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'res.cloudinary.com' ||
    !url.pathname.startsWith(`/${cloudName}/image/upload/`) ||
    !url.pathname.includes(`/profile/${uploadKey}/`)
  ) {
    throw ApiError.badRequest(
      'Upload a profile image using the provided upload signature.',
    );
  }

  return url.toString();
}

export function createSignedUpload(
  userId: string,
  kind: UploadKind,
): SignedUpload {
  const { cloudName, apiKey, apiSecret, folder: rootFolder } =
    getCloudinaryCredentials();
  const userUploadKey = getUserUploadKey(userId);
  const folder = `${rootFolder}/${kind}/${userUploadKey}`;
  const publicId = `${userUploadKey}_${randomUUID()}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const type: CloudinaryUploadType =
    kind === 'document' ? 'authenticated' : 'upload';
  const resourceType: CloudinaryResourceType =
    kind === 'document' ? 'raw' : 'image';
  const signedParams = {
    folder,
    public_id: publicId,
    timestamp: String(timestamp),
    type,
  };
  const signatureString = Object.entries(signedParams)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const signature = createHash('sha1')
    .update(`${signatureString}${apiSecret}`)
    .digest('hex');

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    publicId,
    type,
    resourceType,
  };
}

export function validatePrivateDocument(
  userId: string,
  document: { url: string; publicId: string },
) {
  const { cloudName } = getCloudinaryCredentials();
  const userUploadKey = getUserUploadKey(userId);
  const publicIdName = document.publicId.split('/').pop() ?? '';

  let url: URL;
  try {
    url = new URL(document.url);
  } catch {
    throw ApiError.badRequest('The uploaded document URL is invalid.');
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'res.cloudinary.com' ||
    !url.pathname.startsWith(`/${cloudName}/raw/authenticated/`) ||
    !publicIdName.startsWith(`${userUploadKey}_`) ||
    !url.pathname.includes(publicIdName)
  ) {
    throw ApiError.badRequest(
      'Upload a private document using the provided upload signature.',
    );
  }

  return { url: document.url, publicId: document.publicId };
}

export function createPrivateDocumentUrl(publicId: string): string {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = {
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };
  const signature = createHash('sha1')
    .update(
      `${Object.entries(params)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, value]) => `${key}=${value}`)
        .join('&')}${apiSecret}`,
    )
    .digest('hex');
  const endpoint = new URL(
    `https://api.cloudinary.com/v1_1/${cloudName}/raw/download`,
  );
  endpoint.searchParams.set('public_id', publicId);
  endpoint.searchParams.set('timestamp', timestamp);
  endpoint.searchParams.set('type', 'authenticated');
  endpoint.searchParams.set('signature', signature);
  endpoint.searchParams.set('api_key', apiKey);
  return endpoint.toString();
}

export async function verifyPrivateDocument(
  userId: string,
  document: { url: string; publicId: string },
) {
  const validatedDocument = validatePrivateDocument(userId, document);
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  const endpoint = new URL(
    `https://api.cloudinary.com/v1_1/${cloudName}/resources/raw/authenticated`,
  );
  endpoint.searchParams.set('public_ids[]', validatedDocument.publicId);

  const response = await fetch(endpoint, {
    headers: {
      authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) {
    throw ApiError.badRequest('The uploaded private document could not be found.');
  }
  if (!response.ok) {
    throw new ApiError(
      500,
      'INTERNAL',
      'Could not verify the uploaded document.',
    );
  }

  const result: unknown = await response.json();
  if (
    typeof result !== 'object' ||
    result === null ||
    !('resources' in result) ||
    !Array.isArray(result.resources) ||
    result.resources.length !== 1
  ) {
    throw ApiError.badRequest('The uploaded private document could not be found.');
  }

  const asset: unknown = result.resources[0];
  if (
    typeof asset !== 'object' ||
    asset === null ||
    !('public_id' in asset) ||
    asset.public_id !== validatedDocument.publicId ||
    !('resource_type' in asset) ||
    asset.resource_type !== 'raw' ||
    !('type' in asset) ||
    asset.type !== 'authenticated'
  ) {
    throw ApiError.badRequest(
      'The uploaded file is not a private NID or supporting document.',
    );
  }

  return validatedDocument;
}

export async function verifyListingImages(
  userId: string,
  images: { url: string; publicId: string }[],
) {
  const { cloudName, apiKey, apiSecret, folder: rootFolder } =
    getCloudinaryCredentials();
  const userUploadKey = getUserUploadKey(userId);
  const expectedFolder = `${rootFolder}/listing/${userUploadKey}`;

  for (const image of images) {
    let url: URL;
    try {
      url = new URL(image.url);
    } catch {
      throw ApiError.badRequest('An uploaded listing image URL is invalid.');
    }

    if (
      !image.publicId.startsWith(`${expectedFolder}/${userUploadKey}_`) ||
      url.protocol !== 'https:' ||
      url.hostname !== 'res.cloudinary.com' ||
      !url.pathname.startsWith(`/${cloudName}/image/upload/`)
    ) {
      throw ApiError.badRequest(
        'Upload listing images using the provided upload signature.',
      );
    }
  }

  const endpoint = new URL(
    `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload`,
  );
  for (const image of images) {
    endpoint.searchParams.append('public_ids[]', image.publicId);
  }

  const response = await fetch(endpoint, {
    headers: {
      authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404 || response.status === 400) {
    throw ApiError.badRequest('One or more listing images could not be found.');
  }
  if (!response.ok) {
    throw new ApiError(500, 'INTERNAL', 'Could not verify the listing images.');
  }

  const result: unknown = await response.json();
  if (
    typeof result !== 'object' ||
    result === null ||
    !('resources' in result) ||
    !Array.isArray(result.resources) ||
    result.resources.length !== images.length
  ) {
    throw ApiError.badRequest('One or more listing images could not be found.');
  }

  for (const image of images) {
    const asset = result.resources.find(
      (resource: unknown) =>
        typeof resource === 'object' &&
        resource !== null &&
        'public_id' in resource &&
        resource.public_id === image.publicId,
    );
    if (
      typeof asset !== 'object' ||
      asset === null ||
      !('resource_type' in asset) ||
      asset.resource_type !== 'image' ||
      !('type' in asset) ||
      asset.type !== 'upload' ||
      !('secure_url' in asset) ||
      asset.secure_url !== image.url
    ) {
      throw ApiError.badRequest(
        'One or more listing images are invalid or do not belong to your account.',
      );
    }
  }

  return images;
}
