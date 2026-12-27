import { createSignedUpload, type UploadKind } from '../../config/cloudinary.ts';

const signUpload = (userId: string, kind: UploadKind) =>
  createSignedUpload(userId, kind);

export default { signUpload };
