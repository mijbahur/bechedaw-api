import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { validateProfileImageUrl } from '../../config/cloudinary.ts';
import { ApiError } from '../../shared/api-error.ts';
import type {
  IdentityProfile,
  IdentityProfileResponse,
  IdentityProfileUpdate,
} from './identity.model.ts';
import repository from './identity.repository.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalText(
  input: Record<string, unknown>,
  field: string,
  maxLength: number,
): string | null | undefined {
  if (!(field in input)) return undefined;
  const value = input[field];
  if (value !== null && typeof value !== 'string') {
    throw ApiError.badRequest(`${field} must be text.`);
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > maxLength) {
    throw ApiError.badRequest(`${field} cannot exceed ${maxLength} characters.`);
  }
  return text || null;
}

function parseUpdate(value: unknown, user: AuthenticatedUser): IdentityProfileUpdate {
  if (!isRecord(value)) {
    throw ApiError.badRequest('Profile details must be an object.');
  }

  const allowedFields = new Set([
    'name',
    'profileImage',
    'phone',
    'address',
    ...(user.role === 'seller' ? ['businessName', 'businessDescription'] : []),
  ]);
  if (Object.keys(value).some((field) => !allowedFields.has(field))) {
    throw ApiError.badRequest('One or more profile fields cannot be changed.');
  }
  if (Object.keys(value).length === 0) {
    throw ApiError.badRequest('Choose at least one profile detail to update.');
  }

  const updates: IdentityProfileUpdate = {};
  if ('name' in value) {
    if (typeof value.name !== 'string') {
      throw ApiError.badRequest('Name must be text.');
    }
    const name = value.name.trim();
    if (name.length < 2 || name.length > 100) {
      throw ApiError.badRequest('Name must be between 2 and 100 characters.');
    }
    updates.name = name;
  }

  if ('profileImage' in value) {
    if (value.profileImage !== null && typeof value.profileImage !== 'string') {
      throw ApiError.badRequest('Profile image must be a URL.');
    }
    updates.profileImage = value.profileImage;
  }

  const phone = readOptionalText(value, 'phone', 30);
  const address = readOptionalText(value, 'address', 300);
  if (phone !== undefined) updates.phone = phone;
  if (address !== undefined) updates.address = address;

  if (user.role === 'seller') {
    const businessName = readOptionalText(value, 'businessName', 100);
    const businessDescription = readOptionalText(
      value,
      'businessDescription',
      1000,
    );
    if (businessName !== undefined) updates.businessName = businessName;
    if (businessDescription !== undefined) {
      updates.businessDescription = businessDescription;
    }
  }

  return updates;
}

function toResponse(profile: IdentityProfile): IdentityProfileResponse {
  return {
    id: typeof profile._id === 'string' ? profile._id : profile._id.toHexString(),
    name: profile.name,
    email: profile.email,
    profileImage: profile.profileImage ?? null,
    phone: profile.phone ?? null,
    address: profile.address ?? null,
    role: profile.role,
    sellerStatus: profile.sellerStatus ?? null,
    businessName: profile.businessName ?? null,
    businessDescription: profile.businessDescription ?? null,
  };
}

async function getMyProfile(user: AuthenticatedUser) {
  const profile = await repository.findById(user.id);
  if (!profile) throw ApiError.notFound('User was not found.');
  return toResponse(profile);
}

async function updateMyProfile(user: AuthenticatedUser, input: unknown) {
  const current = await repository.findById(user.id);
  if (!current) throw ApiError.notFound('User was not found.');

  const updates = parseUpdate(input, user);
  if (
    typeof updates.profileImage === 'string' &&
    updates.profileImage !== current.profileImage
  ) {
    updates.profileImage = validateProfileImageUrl(user.id, updates.profileImage);
  }

  const updated = await repository.updateById(user.id, updates);
  if (!updated) throw ApiError.notFound('User was not found.');
  return toResponse(updated);
}

export default { getMyProfile, updateMyProfile };
