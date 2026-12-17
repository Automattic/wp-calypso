/**
 * Client Context for Image Studio
 *
 * Provides context about the current Image Studio state to the AI agent.
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { select } from '@wordpress/data';
import { ImageStudioEntryPoint, store as imageStudioStore } from '../store';
import { getDefaultAspectRatio } from './default-aspect-ratio';
import { getRevisionHistory } from './revision-history';
import type { BlockEditorSelectors, CoreDataSelectors, WPBlock } from '../types/wordpress.d';

export interface ImageStudioMetadata {
	id?: number;
	url?: string;
	title?: string;
	alt?: string;
	width?: number;
	height?: number;
	description?: string;
}

export interface ImageStudioData {
	isOpen: boolean;
	id: number | null;
	style?: string;
	aspect_ratio?: string;
	metadata: ImageStudioMetadata;
	entryPoint: ImageStudioEntryPoint | null;
	blockType: string | null;
	revisions: ImageStudioRevisions;
}

export interface ImageStudioRevisions {
	/** 1-based index of the canvas image in the revision history, or 0 when it isn't in it. */
	index: number;
	count: number;
	canGoBack: boolean;
	canGoForward: boolean;
}

export interface PageContentBlock {
	name: string;
	type?: 'header' | 'content' | 'footer';
	clientId: string;
	attributes?: Record< string, unknown >;
	innerBlocks?: PageContentBlock[];
}

export interface ImageStudioClientContext extends Record< string, unknown > {
	url: string;
	pathname: string;
	search: string;
	environment: 'wp-admin' | 'image-studio';
	imageStudio?: ImageStudioData;
	currentPageContent?: PageContentBlock[];
	constructorArguments?: {
		skip_storage?: boolean;
	};
}

const TEMPLATE_PART_SLUGS = [ 'header', 'header-hero', 'footer' ];

/**
 * Extract rendered text from a WordPress entity field that may be
 * either a plain string or a `{ rendered: string }` object.
 */
function getRenderedText( field: string | { rendered: string } | undefined ): string | undefined {
	if ( ! field ) {
		return undefined;
	}
	if ( typeof field === 'string' ) {
		return field;
	}
	return field.rendered;
}

/**
 * Recursively process blocks to resolve template part inner blocks.
 * Template part blocks don't include their innerBlocks by default;
 * they must be fetched separately from the block editor store.
 */
function processTemplatePartBlocks(
	blocks: WPBlock[],
	getBlocks: ( clientId?: string ) => WPBlock[]
): WPBlock[] {
	return blocks.map( ( block: WPBlock ) => {
		const processed = { ...block };

		if ( block.name === 'core/template-part' || block.name === 'core/post-content' ) {
			processed.innerBlocks = getBlocks( block.clientId );
		}

		if ( processed.innerBlocks?.length ) {
			processed.innerBlocks = processTemplatePartBlocks( processed.innerBlocks, getBlocks );
		}

		return processed;
	} );
}

/**
 * Get the current page content from the block editor.
 * Returns an array of blocks structured with header/content/footer types,
 * matching the format expected by the backend page context processor.
 *
 * Uses raw WordPress client IDs (no compression).
 */
function getCurrentPageContent(): PageContentBlock[] | null {
	try {
		// TODO: remove cast when @wordpress/block-editor exports store types
		const blockEditorSelect = select( blockEditorStore ) as unknown as BlockEditorSelectors;
		if ( ! blockEditorSelect ) {
			return null;
		}

		const { getBlocks, getBlocksByName, getBlock } = blockEditorSelect;

		// Bail early if not in a block editor context (e.g. uploads.php).
		// The store is registered globally but has no blocks outside the editor.
		const rootBlocks = getBlocks();
		if ( ! rootBlocks?.length ) {
			return null;
		}

		// Find header and footer template parts
		const templatePartBlockIds: string[] = getBlocksByName?.( 'core/template-part' ) || [];

		let headerBlockId = templatePartBlockIds.find(
			( blockId: string ) => getBlock( blockId )?.attributes?.slug === 'header-hero'
		);
		if ( ! headerBlockId ) {
			headerBlockId = templatePartBlockIds.find(
				( blockId: string ) => getBlock( blockId )?.attributes?.slug === 'header'
			);
		}
		const footerBlockId = templatePartBlockIds.find(
			( blockId: string ) => getBlock( blockId )?.attributes?.slug === 'footer'
		);

		// Filter content blocks (exclude known template parts)
		const contentBlocks = rootBlocks.filter(
			( b: WPBlock ) =>
				b.name !== 'core/template-part' ||
				! TEMPLATE_PART_SLUGS.includes( b.attributes?.slug as string )
		);

		// Get inner blocks of header and footer
		const headerBlocks = headerBlockId ? getBlocks( headerBlockId ) : [];
		const footerBlocks = footerBlockId ? getBlocks( footerBlockId ) : [];

		// Process all block collections to resolve template part inner blocks
		const processedHeaderBlocks = processTemplatePartBlocks( headerBlocks, getBlocks );
		const processedFooterBlocks = processTemplatePartBlocks( footerBlocks, getBlocks );
		const processedContentBlocks = processTemplatePartBlocks( contentBlocks, getBlocks );

		const allBlocks: PageContentBlock[] = [];

		// Add header
		if ( processedHeaderBlocks.length && headerBlockId ) {
			allBlocks.push( {
				name: 'core/template-part',
				type: 'header',
				clientId: headerBlockId,
				attributes: { ...getBlock( headerBlockId )?.attributes },
				innerBlocks: processedHeaderBlocks,
			} );
		}

		// Add content
		if ( processedContentBlocks.length ) {
			allBlocks.push( ...processedContentBlocks );
		}

		// Add footer
		if ( processedFooterBlocks.length && footerBlockId ) {
			allBlocks.push( {
				name: 'core/template-part',
				type: 'footer',
				clientId: footerBlockId,
				attributes: { ...getBlock( footerBlockId )?.attributes },
				innerBlocks: processedFooterBlocks,
			} );
		}

		return allBlocks.length ? allBlocks : null;
	} catch ( error ) {
		window.console?.warn?.( '[Image Studio] Error getting page content:', error );
		return null;
	}
}

interface DetectedEntity {
	imageStudio: ImageStudioData;
	isOpen: boolean;
}

/**
 * Detect and extract studio entity context when Image Studio is open.
 *
 * Note on URLs in this payload:
 *  - We do NOT add a top-level `url` field on the `imageStudio` entity. The
 *    backend resolves the attachment's canonical URL from the clientId
 *    (attachmentId) via `resolve_image_studio_url()` to avoid agent retry
 *    loops on stale/transient URLs.
 *  - `metadata.url` is populated from `attachment.source_url` strictly as
 *    descriptive context for the agent (e.g. for prompt grounding); it is not
 *    used by the backend to fetch the asset.
 *  - The top-level `url` / `pathname` / `search` fields emitted by
 *    `getClientContext()` describe the editor page location, not the
 *    attachment, and are unrelated to the retry-loop concern above.
 */
function detectImageEntity(): DetectedEntity | null {
	try {
		const storeSelect = select( imageStudioStore );
		if ( ! storeSelect ) {
			return null;
		}

		const attachmentId = storeSelect.getImageStudioAttachmentId?.();
		const isOpen = storeSelect.getIsImageStudioOpen?.() || false;
		const selectedStyle = storeSelect.getSelectedStyle?.() || null;
		// Entrypoint for image studio context
		const entryPoint = storeSelect.getEntryPoint?.() || null;

		const selectedAspectRatio =
			storeSelect.getSelectedAspectRatio?.() || getDefaultAspectRatio( entryPoint, select );

		const blockType = storeSelect.getBlockType?.() || null;

		// Try to get attachment metadata from core store
		// TODO: remove cast when @wordpress/core-data exports store types
		const coreSelect = select( 'core' ) as unknown as CoreDataSelectors;
		const attachment = attachmentId
			? coreSelect.getEntityRecord?.( 'postType', 'attachment', attachmentId )
			: null;

		const metadata: ImageStudioMetadata = attachment
			? {
					id: attachment.id,
					url: attachment.source_url,
					title: getRenderedText( attachment.title ),
					alt: attachment.alt_text,
					width: attachment.media_details?.width,
					height: attachment.media_details?.height,
					description: getRenderedText( attachment.description ),
				}
			: {};

		const revisionHistory = getRevisionHistory(
			{
				originalAttachmentId: storeSelect.getOriginalAttachmentId?.() ?? null,
				currentAttachmentId: attachmentId ?? null,
				draftIds: storeSelect.getDraftIds?.() ?? [],
				savedAttachmentIds: storeSelect.getSavedAttachmentIds?.() ?? [],
				annotatedIds: storeSelect.getAnnotatedAttachmentIds?.() ?? [],
			},
			( id ) => coreSelect.getEntityRecord?.( 'postType', 'attachment', id )
		);

		const imageStudio: ImageStudioData = {
			isOpen,
			id: attachmentId,
			entryPoint, // 'editor_block' | 'media_library' | etc.
			blockType, // 'core/image' | etc.
			metadata,
			revisions: {
				index: revisionHistory.currentIndex + 1,
				count: revisionHistory.revisions.length,
				canGoBack: revisionHistory.canGoBack,
				canGoForward: revisionHistory.canGoForward,
			},
		};

		if ( selectedStyle && selectedStyle !== 'none' ) {
			imageStudio.style = selectedStyle;
		}

		if ( selectedAspectRatio ) {
			imageStudio.aspect_ratio = selectedAspectRatio;
		}

		return { imageStudio, isOpen };
	} catch ( error ) {
		window.console?.warn?.( '[Image Studio] Error detecting image entity:', error );
		return null;
	}
}

export function getClientContext(): ImageStudioClientContext {
	const detected = detectImageEntity();

	let environment: ImageStudioClientContext[ 'environment' ] = 'wp-admin';
	if ( detected?.isOpen ) {
		environment = 'image-studio';
	}

	const context: ImageStudioClientContext = {
		url: window.location.href,
		pathname: window.location.pathname,
		search: window.location.search,
		environment,
	};

	if ( detected?.imageStudio ) {
		context.imageStudio = detected.imageStudio;
	}

	const currentPageContent = getCurrentPageContent();
	if ( currentPageContent ) {
		context.currentPageContent = currentPageContent;
	}

	return context;
}

export const contextProvider = {
	getClientContext,
};
