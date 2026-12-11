import { mcpConnectionsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type AiTool = 'chatgpt' | 'claude';

/** A ChatGPT or Claude row's status, or `stuck` to offer Try again, or null to offer Connect. */
export type AiToolRowStatus = 'connected' | 'read_only' | 'waiting' | 'stuck' | null;

// The same timings as the "Which AI do you use?" step in wp-admin Site Setup.
const POLL_INTERVAL_MS = 4000;
const WAIT_TIMEOUT_MS = 10 * 60 * 1000;
const TRY_AGAIN_AFTER_MS = 30 * 1000;

const isAiTool = ( value: string ): value is AiTool => value === 'chatgpt' || value === 'claude';

const NO_TOOLS: AiTool[] = [];

/**
 * Tracks the user's ChatGPT, Claude and other AI tool connections to WordPress.com while they connect one in another
 * tab, the way wp-admin Site Setup's "Which AI do you use?" step does.
 *
 * After a Connect click it checks every few seconds for up to ten minutes, and whenever the tab or window is shown
 * again. A tool still not connected 30 seconds after the click, once the user is back, offers Try again.
 */
export function useAiToolConnections() {
	// The tool whose Connect was clicked last, while it isn't connected yet.
	const [ waiting, setWaiting ] = useState< { tool: AiTool; startedAt: number } | null >( null );
	// The tool offering Try again.
	const [ stuck, setStuck ] = useState< AiTool | null >( null );
	// The tools whose Connect was clicked.
	const [ clicked, setClicked ] = useState< AiTool[] >( [] );
	// After Copy prompt, the count of other AI tools to beat: the first count read, lowered if it drops.
	const [ otherWait, setOtherWait ] = useState< {
		baseline: number | null;
		startedAt: number;
	} | null >( null );
	const [ otherConnected, setOtherConnected ] = useState( false );
	// The tools that were connected when the view opened, once known.
	const [ alreadyConnected, setAlreadyConnected ] = useState< AiTool[] | null >( null );
	// Whether the user came back to this tab or window since the last Connect click.
	const backSinceClick = useRef( false );

	const { data, refetch, isFetchedAfterMount, dataUpdatedAt, errorUpdatedAt } = useQuery( {
		...mcpConnectionsQuery(),
		refetchInterval: waiting || otherWait ? POLL_INTERVAL_MS : false,
		// The user finishes connecting in the AI tool's tab, so keep checking while this one is hidden.
		refetchIntervalInBackground: true,
		// Checked on every return below instead, including a switch between windows.
		refetchOnWindowFocus: false,
	} );

	// Most recently connected first, as the endpoint lists them.
	const connected = useMemo(
		() =>
			Array.isArray( data?.connections )
				? Array.from( new Set( data.connections.filter( isAiTool ) ) )
				: NO_TOOLS,
		[ data?.connections ]
	);
	const readOnly = connected.length > 0 && data?.access_level === 'read_only';
	const otherCount = Number.isInteger( data?.other_connections )
		? ( data?.other_connections as number )
		: null;

	useEffect( () => {
		if ( alreadyConnected === null && isFetchedAfterMount && data ) {
			setAlreadyConnected( connected.filter( ( tool ) => ! clicked.includes( tool ) ) );
		}
	}, [ alreadyConnected, isFetchedAfterMount, data, connected, clicked ] );

	// Coming back to the tab is when someone who finished connecting expects to see it. Switching windows fires
	// only `focus` and `blur`, so leaving for the AI tool's own window counts as leaving too.
	useEffect( () => {
		const onReturn = () => {
			if ( document.visibilityState !== 'visible' ) {
				backSinceClick.current = false;
				return;
			}
			// A return to the tab fires both events: one check is enough.
			if ( backSinceClick.current ) {
				return;
			}
			backSinceClick.current = true;
			refetch();
		};
		const onLeave = () => {
			backSinceClick.current = false;
		};
		document.addEventListener( 'visibilitychange', onReturn );
		window.addEventListener( 'focus', onReturn );
		window.addEventListener( 'blur', onLeave );
		return () => {
			document.removeEventListener( 'visibilitychange', onReturn );
			window.removeEventListener( 'focus', onReturn );
			window.removeEventListener( 'blur', onLeave );
		};
	}, [ refetch ] );

	// Each check, successful or not, decides whether the wait is over or the tool needs Try again.
	useEffect( () => {
		if ( ! waiting ) {
			return;
		}
		if ( connected.includes( waiting.tool ) ) {
			setWaiting( null );
			setStuck( ( current ) => ( current === waiting.tool ? null : current ) );
			return;
		}
		if ( backSinceClick.current && Date.now() - waiting.startedAt >= TRY_AGAIN_AFTER_MS ) {
			setStuck( waiting.tool );
		}
	}, [ waiting, connected, dataUpdatedAt, errorUpdatedAt ] );

	useEffect( () => {
		if ( ! waiting ) {
			return;
		}
		const timeout = setTimeout(
			() => {
				setStuck( waiting.tool );
				setWaiting( null );
			},
			WAIT_TIMEOUT_MS - ( Date.now() - waiting.startedAt )
		);
		return () => clearTimeout( timeout );
	}, [ waiting ] );

	// A tool connected through a copied prompt shows up only as a higher count of other AI tools.
	useEffect( () => {
		if ( ! otherWait || otherCount === null ) {
			return;
		}
		if ( otherWait.baseline === null || otherCount < otherWait.baseline ) {
			setOtherWait( { ...otherWait, baseline: otherCount } );
		} else if ( otherCount > otherWait.baseline ) {
			setOtherConnected( true );
			setOtherWait( null );
		}
	}, [ otherWait, otherCount ] );

	useEffect( () => {
		if ( ! otherWait ) {
			return;
		}
		const timeout = setTimeout(
			() => setOtherWait( null ),
			WAIT_TIMEOUT_MS - ( Date.now() - otherWait.startedAt )
		);
		return () => clearTimeout( timeout );
	}, [ otherWait ] );

	const startWaiting = useCallback( ( tool: AiTool ) => {
		backSinceClick.current = false;
		setClicked( ( current ) => ( current.includes( tool ) ? current : [ ...current, tool ] ) );
		setWaiting( { tool, startedAt: Date.now() } );
		// A new wait replaces a stuck one.
		setStuck( null );
	}, [] );

	const startWaitingForOther = useCallback( () => {
		setOtherWait( ( current ) => {
			// The count before the copy, when it has been read; a later copy keeps the lower count.
			const counts = [ current?.baseline, otherCount ].filter(
				( count ): count is number => typeof count === 'number'
			);
			return { baseline: counts.length ? Math.min( ...counts ) : null, startedAt: Date.now() };
		} );
	}, [ otherCount ] );

	const waitingFor = waiting?.tool ?? null;

	const getRowStatus = ( tool: AiTool ): AiToolRowStatus => {
		if ( connected.includes( tool ) ) {
			return readOnly ? 'read_only' : 'connected';
		}
		if ( stuck === tool ) {
			return 'stuck';
		}
		return waitingFor === tool ? 'waiting' : null;
	};

	return {
		connected,
		alreadyConnected,
		clicked,
		readOnly,
		stuck,
		otherConnected,
		getRowStatus,
		startWaiting,
		startWaitingForOther,
	};
}
