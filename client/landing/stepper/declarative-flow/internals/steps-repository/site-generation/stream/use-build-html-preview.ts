import { useEffect, useRef, useState } from 'react';
import { MAX_PREVIEW_HTML_BYTES, parsePreviewAssets } from './html-preview-document';
import { isDirectStream } from './types';
import type { PreviewAssets } from './html-preview-document';
import type { StreamPreview } from './reducer';
import type { BuildWowStreamView } from './use-build-wow-stream';

// A Direct load this old gives way to a newer revision, so one stalled
// request cannot hold a page on an old revision for good.
export const STALLED_DIRECT_LOAD_MS = 9000;

export function useBuildHtmlPreview(
	reference: StreamPreview | undefined,
	stream: BuildWowStreamView | null
) {
	const [ loaded, setLoaded ] = useState< {
		key: string;
		documentId: string;
		html: string;
		assets: PreviewAssets;
		ready: boolean;
	} | null >( null );
	const [ failedKey, setFailedKey ] = useState< string | null >( null );
	const previewUrl = stream?.info.previewUrl;
	const runId = stream?.info.runId;
	const blogId = stream?.info.blogId;
	const snapshotUrl = stream?.info.snapshotUrl;
	const authorize = stream?.authorize;
	const route = reference?.route;
	const epoch = reference?.epoch;
	const documentId = reference?.documentId;
	const ready = reference?.ready;
	const key = `${ blogId }:${ runId }:${ epoch }:${ route }`;
	// Direct revises a page about once a second while it streams, faster than a
	// load can finish, so a revision never cancels a load: the newest one is
	// fetched once the current load is done. A new page, epoch or run still
	// starts over. Other modes restart the load on every revision.
	const isDirect = !! stream && isDirectStream( stream.info );
	const isStarter = stream?.info.graph === 'starter';
	const revision = `${ documentId }:${ ready }`;
	const scope = isDirect ? key : `${ key }:${ revision }`;
	const latest = useRef( revision );
	latest.current = revision;
	const refresh = useRef< ( () => void ) | null >( null );

	useEffect( () => {
		if (
			! previewUrl ||
			! snapshotUrl ||
			! runId ||
			! route ||
			! epoch ||
			! documentId ||
			! authorize
		) {
			return;
		}
		const controller = new AbortController();
		let timer: ReturnType< typeof setTimeout > | undefined;
		let failures = 0;
		let loading = false;
		let request: AbortController | null = null;
		let requested = '';
		let startedAt = 0;
		let stallTimer: ReturnType< typeof setTimeout > | undefined;
		setFailedKey( null );
		const load = async () => {
			const own = new AbortController();
			const abort = () => own.abort();
			controller.signal.addEventListener( 'abort', abort, { once: true } );
			request = own;
			requested = latest.current;
			const revision = requested;
			startedAt = Date.now();
			loading = true;
			try {
				const authorization = await authorize();
				if ( own.signal.aborted ) {
					return;
				}
				if ( ! authorization ) {
					throw new Error( 'Preview authentication unavailable' );
				}
				const url = new URL( previewUrl );
				url.search = new URLSearchParams( { run_id: runId, route } ).toString();
				const response = await fetch( url.href, {
					headers: { Authorization: authorization },
					credentials: 'omit',
					redirect: 'error',
					signal: own.signal,
				} );
				if ( ! response.ok ) {
					throw new Error( 'Preview unavailable' );
				}
				const body = await response.json();
				if (
					body?.v !== 1 ||
					body.run_id !== runId ||
					body.route !== route ||
					body.epoch !== epoch ||
					( isStarter && ready && body.ready !== true ) ||
					body.format !== 'dsl-html' ||
					typeof body.document_id !== 'string' ||
					! /^[a-f0-9]{64}$/.test( body.document_id ) ||
					typeof body.html !== 'string' ||
					! body.html.trim() ||
					new Blob( [ body.html ] ).size > MAX_PREVIEW_HTML_BYTES
				) {
					throw new Error( 'Invalid preview document' );
				}
				if ( own.signal.aborted ) {
					return;
				}
				setLoaded( {
					key,
					documentId: body.document_id,
					html: body.html,
					ready: body.ready === true && ( ! isStarter || ready === true ),
					assets: parsePreviewAssets( body.assets, snapshotUrl ),
				} );
				failures = 0;
				if (
					isDirect &&
					latest.current !== revision &&
					latest.current !== `${ body.document_id }:${ body.ready === true }`
				) {
					loading = false;
					void load();
					return;
				}
				if (
					typeof body.assets_expires_at === 'number' &&
					Number.isFinite( body.assets_expires_at )
				) {
					const delay = Math.max(
						30000,
						Math.min( 300000, body.assets_expires_at * 1000 - Date.now() - 60000 )
					);
					timer = setTimeout( load, delay );
				}
				loading = false;
			} catch {
				if ( own.signal.aborted ) {
					return;
				}
				loading = false;
				if ( failures < 3 ) {
					timer = setTimeout( load, 1000 * 2 ** failures++ );
				} else {
					setFailedKey( key );
				}
			} finally {
				controller.signal.removeEventListener( 'abort', abort );
				if ( ! loading ) {
					clearTimeout( stallTimer );
				}
			}
		};
		refresh.current = () => {
			if ( controller.signal.aborted ) {
				return;
			}
			if ( loading ) {
				const age = Date.now() - startedAt;
				if ( ! isDirect || requested === latest.current ) {
					return;
				}
				if ( age < STALLED_DIRECT_LOAD_MS ) {
					clearTimeout( stallTimer );
					stallTimer = setTimeout( () => refresh.current?.(), STALLED_DIRECT_LOAD_MS - age );
					return;
				}
				request?.abort();
			}
			clearTimeout( stallTimer );
			clearTimeout( timer );
			failures = 0;
			setFailedKey( null );
			void load();
		};
		void load();
		return () => {
			refresh.current = null;
			controller.abort();
			clearTimeout( timer );
			clearTimeout( stallTimer );
		};
		// The scope stands in for documentId and ready, which restart only a non-Direct load.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ previewUrl, snapshotUrl, runId, route, epoch, authorize, key, isDirect, isStarter, scope ] );
	useEffect( () => {
		refresh.current?.();
	}, [ revision ] );

	return {
		documentId: reference && loaded?.key === key ? loaded.documentId : null,
		html: reference && loaded?.key === key ? loaded.html : null,
		assets: reference && loaded?.key === key ? loaded.assets : undefined,
		failed: failedKey === key,
		ready: reference && loaded?.key === key ? loaded.ready : false,
	};
}
