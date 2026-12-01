import { createLink } from '@tanstack/react-router';
import { NoticeActionLink, NoticeActionLinkButton } from './actions';

// Not re-exported from the notice's index, which Calypso pages outside the router import.

/**
 * `NoticeActionLink` for router destinations (`to`, `params`, …).
 */
export const RouterNoticeActionLink = createLink( NoticeActionLink );

/**
 * `NoticeActionLinkButton` for router destinations (`to`, `params`, …).
 */
export const RouterNoticeActionLinkButton = createLink( NoticeActionLinkButton );
