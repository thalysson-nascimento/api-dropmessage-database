import { NotificationTypeEnum } from "../enums/notification.enum";

export interface NotificationActor {
  profileId?: string;
  id: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface NotificationTarget {
  id: string;
  type: "photo" | "video" | "match" | "message" | "global-chat" | "profile";
  thumbnailUrl: string | null;
}

export interface NotificationActionMeta {
  commentText?: string;
  emotion?: string;
  totalCount?: number;
  isFollowing?: boolean;
}

export interface NotificationItem {
  viewerHasLiked?: boolean;
  id: string;
  type: NotificationTypeEnum;
  subscription: boolean;
  actors: NotificationActor[];
  target: NotificationTarget | null;
  meta?: NotificationActionMeta; // ✅ voltou
  match: boolean; // ✅ NOVO
  createdAt: string;
  isRead: boolean;
}

export interface GetNotificationResponse {
  subscription: boolean;
  items: NotificationItem[];
}
