import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import Main from 'calypso/components/main';
import DiscoverNavigation from 'calypso/reader/discover/components/navigation';
import { NETWORK_TAB } from 'calypso/reader/discover/helper';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { buildNetworkDocument, networkMarkdown } from './agent';
import { useNetworkSnapshot } from './use-snapshot';

import './style.scss';

type Format = 'markdown' | 'json';

export function NetworkAgentPage() {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { data } = useNetworkSnapshot();
	const [ format, setFormat ] = useState< Format >( 'markdown' );
	const [ copied, setCopied ] = useState( false );

	const text = useMemo( () => {
		if ( ! data ) {
			return '';
		}
		const doc = buildNetworkDocument( data );
		return format === 'markdown' ? networkMarkdown( doc ) : JSON.stringify( doc, null, 2 );
	}, [ data, format ] );

	const copy = async () => {
		try {
			await navigator.clipboard.writeText( text );
			setCopied( true );
			window.setTimeout( () => setCopied( false ), 2000 );
			dispatch(
				recordReaderTracksEvent( 'calypso_reader_discover_network_agent_view_copied', { format } )
			);
		} catch {
			setCopied( false );
		}
	};

	const download = () => {
		const type = format === 'markdown' ? 'text/markdown' : 'application/json';
		const url = URL.createObjectURL( new Blob( [ text ], { type } ) );
		const link = document.createElement( 'a' );
		link.href = url;
		link.download = format === 'markdown' ? 'wordpress-network.md' : 'wordpress-network.json';
		link.click();
		URL.revokeObjectURL( url );
	};

	return (
		<Main fullWidthLayout className="discover-network-agent-page">
			<DocumentHead title={ translate( 'Network summary for agents' ) } />
			<DiscoverNavigation selectedTab={ NETWORK_TAB } />
			<div className="discover-network-agent-page__body">
				<div className="discover-network-agent-page__toolbar">
					<Button
						variant={ format === 'markdown' ? 'primary' : 'secondary' }
						__next40pxDefaultSize
						onClick={ () => setFormat( 'markdown' ) }
					>
						{ translate( 'Markdown' ) }
					</Button>
					<Button
						variant={ format === 'json' ? 'primary' : 'secondary' }
						__next40pxDefaultSize
						onClick={ () => setFormat( 'json' ) }
					>
						{ translate( 'JSON' ) }
					</Button>
					<Button variant="secondary" __next40pxDefaultSize onClick={ copy }>
						{ copied ? translate( 'Copied' ) : translate( 'Copy' ) }
					</Button>
					<Button variant="secondary" __next40pxDefaultSize onClick={ download }>
						{ translate( 'Download' ) }
					</Button>
					<Button variant="tertiary" __next40pxDefaultSize href="/discover-our-network">
						{ translate( 'Back to the map' ) }
					</Button>
				</div>
				<pre className="discover-network-agent-page__document">{ text }</pre>
			</div>
		</Main>
	);
}
