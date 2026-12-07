import { Spinner } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import Main from 'calypso/components/main';
import DiscoverNavigation from 'calypso/reader/discover/components/navigation';
import { NETWORK_TAB } from 'calypso/reader/discover/helper';
import { NetworkExplorer } from './network-explorer';
import { useNetworkSnapshot } from './use-snapshot';

import './style.scss';

export function DiscoverNetwork() {
	const translate = useTranslate();
	const { data, isPending } = useNetworkSnapshot();

	return (
		<Main fullWidthLayout className="discover-network-page">
			<DocumentHead title={ translate( 'Discover our network' ) } />
			<div className="discover-network-page__nav">
				<DiscoverNavigation selectedTab={ NETWORK_TAB } />
			</div>
			<header className="discover-network-page__header">
				<h1>{ translate( 'Discover our network' ) }</h1>
				<p>
					{ translate(
						'Sites on WordPress.com, mapped by what they write about. Drag to explore, scroll to zoom, and select a site to follow its pathways.'
					) }
				</p>
			</header>
			{ isPending || ! data ? <Spinner /> : <NetworkExplorer snapshot={ data } /> }
		</Main>
	);
}
