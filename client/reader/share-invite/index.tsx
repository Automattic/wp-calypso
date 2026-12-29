import {
	markReadShareInviteSeenMutation,
	readShareInviteQuery,
	subscribeReadShareInviteMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import './style.scss';

const seenInSession = new Set< string >();

function shortenName( name: string ) {
	const characters = Array.from( name );
	if ( characters.length <= 40 ) {
		return name;
	}
	const prefix = characters.slice( 0, 40 ).join( '' );
	const boundary = prefix.lastIndexOf( ' ' );
	return ( boundary > 0 ? prefix.slice( 0, boundary ) : prefix ) + '…';
}

export function ReaderShareInvite( {
	code,
	blogId,
	postId,
	onOpenChange,
}: {
	code: string;
	blogId: number;
	postId: number;
	onOpenChange: ( open: boolean ) => void;
} ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const userId = useSelector( getCurrentUserId );
	const originalUserId = useRef( userId );
	const queryClient = useQueryClient();
	const titleId = useId();
	const heading = useRef< HTMLHeadingElement >( null );
	const receipt = useRef< HTMLParagraphElement >( null );
	const recorded = useRef( false );
	const finished = useRef( false );
	const [ closed, setClosed ] = useState( false );
	const [ ready, setReady ] = useState( false );
	const [ storageKey, setStorageKey ] = useState< string >();
	const [ alreadySeen, setAlreadySeen ] = useState( true );
	const { mutate: markSeen } = useMutation( markReadShareInviteSeenMutation() );
	const subscribe = useMutation( subscribeReadShareInviteMutation( queryClient ) );
	const invite = useQuery( {
		...readShareInviteQuery( { code, blogId, postId } ),
		enabled: Boolean(
			userId && userId === originalUserId.current && storageKey && ! alreadySeen && ! closed
		),
	} );
	const data = invite.data;
	const open = Boolean(
		userId &&
		userId === originalUserId.current &&
		! closed &&
		ready &&
		data?.eligible &&
		data.signed_in
	);
	const track = useCallback(
		( suffix: string, properties: Record< string, string > = {} ) => {
			dispatch(
				recordReaderTracksEvent(
					`calypso_reader_share_invite_${ suffix }`,
					{ surface: 'reader', signed_in: true, ...properties },
					{ pathnameOverride: window.location.pathname }
				)
			);
		},
		[ dispatch ]
	);

	useEffect( () => {
		let active = true;
		if ( ! window.crypto?.subtle ) {
			setClosed( true );
			return;
		}
		// Persist only a digest, scoped to the account; never store the share code.
		void window.crypto.subtle
			.digest( 'SHA-256', new TextEncoder().encode( code ) )
			.then( ( digest ) => {
				if ( ! active ) {
					return;
				}
				const hash = Array.from( new Uint8Array( digest ), ( value ) =>
					value.toString( 16 ).padStart( 2, '0' )
				).join( '' );
				const key = `reader-share-invite:${ userId }:${ hash }`;
				let persisted = false;
				try {
					persisted = window.localStorage.getItem( key ) === 'seen';
				} catch {
					// In-memory suppression still works when browser storage is unavailable.
				}
				setAlreadySeen( persisted || seenInSession.has( key ) );
				setStorageKey( key );
			} )
			.catch( () => setClosed( true ) );
		return () => {
			active = false;
		};
	}, [ code, userId ] );

	useEffect( () => {
		const check = () => {
			setReady(
				! Array.from(
					document.querySelectorAll(
						'.components-modal__screen-overlay, dialog[open], [data-cookie-banner], [aria-modal="true"]'
					)
				).some(
					( element ) =>
						! element.closest( '.reader-share-invite__overlay' ) &&
						window.getComputedStyle( element ).display !== 'none' &&
						window.getComputedStyle( element ).visibility !== 'hidden'
				)
			);
		};
		if ( ! data?.eligible || closed ) {
			return;
		}
		check();
		const observer = new MutationObserver( check );
		observer.observe( document.body, { childList: true, subtree: true, attributes: true } );
		return () => observer.disconnect();
	}, [ data, closed ] );

	useEffect( () => {
		if ( ! open || ! storageKey ) {
			return;
		}
		onOpenChange( true );
		heading.current?.focus();
		if ( ! recorded.current ) {
			recorded.current = true;
			seenInSession.add( storageKey );
			try {
				window.localStorage.setItem( storageKey, 'seen' );
			} catch {
				// The account record and in-memory marker provide the fallback.
			}
			markSeen( code );
			track( 'shown' );
		}
		return () => onOpenChange( false );
	}, [ open, storageKey, onOpenChange, code, track, markSeen ] );

	const close = useCallback(
		( method: string ) => {
			if ( finished.current ) {
				return;
			}
			finished.current = true;
			setClosed( true );
			if ( recorded.current ) {
				track( 'dismissed', { method } );
			}
		},
		[ track ]
	);

	useEffect( () => {
		if ( ! open ) {
			return;
		}
		const guardShortcuts = ( event: KeyboardEvent ) => {
			// Tab must reach the modal's focus trap; other keys must not reach Reader shortcuts.
			if ( event.key === 'Tab' ) {
				return;
			}
			event.stopPropagation();
			if ( event.key === 'Escape' ) {
				event.preventDefault();
				close( 'escape' );
			}
		};
		window.addEventListener( 'keydown', guardShortcuts, true );
		return () => window.removeEventListener( 'keydown', guardShortcuts, true );
	}, [ open, close ] );

	useEffect( () => {
		const onRouteChange = () => close( 'route_change' );
		window.addEventListener( 'popstate', onRouteChange );
		window.addEventListener( 'hashchange', onRouteChange );
		return () => {
			window.removeEventListener( 'popstate', onRouteChange );
			window.removeEventListener( 'hashchange', onRouteChange );
		};
	}, [ close ] );

	useEffect(
		() => () => {
			if ( recorded.current && ! finished.current ) {
				track( 'dismissed', { method: 'route_change' } );
			}
		},
		[ track ]
	);

	useEffect( () => {
		if ( subscribe.isSuccess ) {
			receipt.current?.focus();
		}
	}, [ subscribe.isSuccess ] );

	if ( ! open || ! data?.eligible ) {
		return null;
	}
	const subscribeLabel = translate( 'Subscribe to %s', { args: data.blog.name } );
	return (
		<Modal
			className="reader-share-invite"
			overlayClassName="reader-share-invite__overlay"
			aria={ { labelledby: titleId } }
			__experimentalHideHeader
			focusOnMount={ false }
			shouldCloseOnClickOutside={ false }
			onRequestClose={ ( event ) => close( event?.type === 'keydown' ? 'escape' : 'close_button' ) }
		>
			<button
				className="reader-share-invite__close"
				type="button"
				aria-label={ translate( 'Close invitation' ) }
				onClick={ () => close( 'close_button' ) }
			>
				×
			</button>
			<div className="reader-share-invite__identity">
				{ data.sharer.avatar_url ? (
					<img className="reader-share-invite__avatar" src={ data.sharer.avatar_url } alt="" />
				) : (
					<span className="reader-share-invite__avatar" aria-hidden="true" />
				) }
				<h2
					id={ titleId }
					ref={ heading }
					tabIndex={ -1 }
					aria-label={ String(
						translate( '%s shared this post', { args: data.sharer.display_name } )
					) }
				>
					{ translate( '{{name}}%s{{/name}} shared this post', {
						args: shortenName( data.sharer.display_name ),
						components: { name: <bdi /> },
					} ) }
				</h2>
			</div>
			{ subscribe.isSuccess ? (
				<p className="reader-share-invite__receipt" ref={ receipt } tabIndex={ -1 } role="status">
					{ translate( 'You’re now subscribed to %s', { args: data.blog.name } ) }
				</p>
			) : null }
			<div className="reader-share-invite__actions">
				{ ! subscribe.isSuccess && (
					<button
						type="button"
						className="reader-share-invite__subscribe"
						aria-label={ String( subscribeLabel ) }
						disabled={ subscribe.isPending }
						onClick={ () => {
							track( 'subscribe_clicked' );
							subscribe.mutate(
								{ code, blogId: data.blog.ID, url: data.blog.URL },
								{ onSuccess: () => track( 'subscribed' ) }
							);
						} }
					>
						{ translate( 'Subscribe to {{name}}%s{{/name}}', {
							args: shortenName( data.blog.name ),
							components: { name: <bdi /> },
						} ) }
					</button>
				) }
				<button
					type="button"
					className="reader-share-invite__keep-reading"
					onClick={ () => close( 'keep_reading' ) }
				>
					{ translate( 'Keep reading' ) }
				</button>
			</div>
			{ subscribe.isError && (
				<p className="reader-share-invite__error" role="alert">
					{ translate( 'Couldn’t subscribe. Try again.' ) }
				</p>
			) }
		</Modal>
	);
}
