import { lazyWithRetry } from '../../utils/lazy-component';

// Only the reply that ends a turn with backend writes shows it, so other chats never download it.
export const SavedChanges = lazyWithRetry(
	() => import( /* webpackChunkName: "am-saved-changes" */ './index' )
);
