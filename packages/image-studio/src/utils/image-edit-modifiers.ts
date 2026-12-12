/**
 * Types and helpers for WordPress core's `POST /wp/v2/media/<id>/edit` route,
 * which edits the stored file on the server and saves the result as a new attachment.
 * See `WP_REST_Attachments_Controller::edit_media_item()`.
 */

export type ImageEditModifier =
	| { type: 'rotate'; args: { angle: number } }
	| { type: 'flip'; args: { flip: { horizontal: boolean; vertical: boolean } } }
	| { type: 'crop'; args: { left: number; top: number; width: number; height: number } };

/**
 * MIME types the edit route accepts. Core rejects others with `rest_cannot_edit_file_type`.
 */
export const IMAGE_EDIT_SUPPORTED_MIME_TYPES: readonly string[] = [
	'image/jpeg',
	'image/png',
	'image/gif',
	'image/webp',
	'image/avif',
	'image/heic',
];

/**
 * @param mimeType - The attachment's MIME type, if known.
 * @returns Whether the edit route can edit the attachment. An unknown type is left to the server.
 */
export function canEditImageMimeType( mimeType?: string | null ): boolean {
	return ! mimeType || IMAGE_EDIT_SUPPORTED_MIME_TYPES.includes( mimeType );
}
