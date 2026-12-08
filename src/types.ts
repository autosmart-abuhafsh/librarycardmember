export type UserRole = 'admin' | 'member';
export type MemberStatus = 'Active' | 'Inactive' | 'Suspended';
export type CardTemplateId = 'classic-sky' | 'executive-charcoal' | 'minimal-white';

export interface UserProfile {
  uid: string;
  memberId: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  photoURL: string;
  role: UserRole;
  memberCategory: string;
  joinDate: string;
  expiryDate: string;
  status: MemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryItem {
  id: string;
  categoryName: string;
  description: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

export interface LibraryItem {
  id: string;
  title: string;
  categoryId: string;
  url: string;
  shortDescription: string;
  fullDescription: string;
  thumbnailURL: string;
  icon: string;
  badge: string;
  isPublished: boolean;
  isFeatured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemberCardConfig {
  id: string;
  userId: string;
  memberId: string;
  templateId: CardTemplateId;
  showPhoto: boolean;
  showQR: boolean;
  cardStatus: MemberStatus;
  issueDate: string;
  expiryDate: string;
  customNote: string;
  updatedAt: string;
}

export interface MemberCardBundle {
  user: UserProfile;
  card: MemberCardConfig;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  activityType: string;
  description: string;
  timestamp: string;
}

export interface AppSettings {
  id: string;
  appName: string;
  subtitle: string;
  portalDescription: string;
  brandName: string;
  registrationNote: string;
  logoURL: string;
  primaryColor: string;
  accentColor: string;
  defaultCardTemplate: CardTemplateId;
  defaultShowQR: boolean;
  defaultShowPhoto: boolean;
  defaultExpiryMonths: number;
  updatedAt: string;
}

export interface AdminStats {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  suspendedMembers: number;
  totalLibrary: number;
  publishedLibrary: number;
  featuredLibrary: number;
  recentActivitiesCount: number;
  memberGrowth: { month: string; count: number }[];
  loginActivity: { day: string; count: number }[];
  libraryGrowth: { month: string; count: number }[];
}

export interface PortalSecurityConfig {
  enabled: boolean;
  hasPasscode: boolean;
  hasPin: boolean;
  managedByEnv?: boolean;
  passcodeLockedByEnv?: boolean;
  pinLockedByEnv?: boolean;
}
