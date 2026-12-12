import { Button, __experimentalVStack as VStack } from '@wordpress/components';
import { chevronRight } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { describeSite, describeTopic, topicStats } from './agent';
import { AgentView } from './agent-view';
import type { AgentSummary, NetworkIndex } from './agent';
import type { NetworkSite, Topic } from './types';

interface BlazeInfo {
	source: NetworkSite;
	audience: NetworkSite[];
	category: string;
}

interface Props {
	blaze: BlazeInfo | null;
	onBackToBlaze: () => void;
	mode: 'details' | 'agent';
	onModeChange: ( mode: 'details' | 'agent' ) => void;
	networkSummary: AgentSummary;
	isOpen: boolean;
	onClose: () => void;
	site: NetworkSite | null;
	topic: Topic | null;
	index: NetworkIndex;
	neighbours: NetworkSite[];
	suggestions: NetworkSite[];
	isLoggedIn: boolean;
	isFollowed: boolean;
	isFollowing: boolean;
	onFollow: ( site: NetworkSite ) => void;
	onSelect: ( site: NetworkSite ) => void;
	onTopic: ( name: string ) => void;
}

function SiteList( { sites, onSelect }: { sites: NetworkSite[]; onSelect: Props[ 'onSelect' ] } ) {
	return (
		<ul className="discover-network__list">
			{ sites.map( ( site ) => (
				<li key={ site.id }>
					<Button variant="link" onClick={ () => onSelect( site ) }>
						{ site.name }
					</Button>
				</li>
			) ) }
		</ul>
	);
}

function BlazedPost( {
	blaze,
	onSelect,
	isLoggedIn,
}: {
	blaze: BlazeInfo;
	onSelect: Props[ 'onSelect' ];
	isLoggedIn: boolean;
} ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { source, audience, category } = blaze;
	const reach = audience.reduce( ( total, site ) => total + ( site.followers ?? 0 ), 0 );

	return (
		<VStack spacing={ 3 } className="discover-network__blazed">
			<span className="discover-network__topic-kind">{ translate( 'Boosted with Blaze' ) }</span>
			{ source.sample.image && (
				<img className="discover-network__blazed-image" src={ source.sample.image } alt="" />
			) }
			<h2 className="discover-network__blazed-title">
				<a href={ source.sample.url || source.url } target="_blank" rel="noreferrer">
					{ source.sample.title || source.name }
				</a>
			</h2>
			<p>
				{ translate( 'From %(site)s, shown to readers across %(topic)s.', {
					args: { site: source.name, topic: category },
				} ) }
			</p>
			<dl className="discover-network__stats">
				<div>
					<dd>{ audience.length }</dd>
					<dt>{ translate( 'Sites reached' ) }</dt>
				</div>
				<div>
					<dd>{ new Intl.NumberFormat( 'en', { notation: 'compact' } ).format( reach ) }</dd>
					<dt>{ translate( 'Followers' ) }</dt>
				</div>
			</dl>
			<h3>{ translate( 'Where it appears' ) }</h3>
			<SiteList sites={ audience.slice( 0, 12 ) } onSelect={ onSelect } />
			<Button
				variant="primary"
				__next40pxDefaultSize
				href={ isLoggedIn ? '/advertising' : '/start' }
				onClick={ () =>
					dispatch(
						recordReaderTracksEvent( 'calypso_reader_discover_network_blaze_cta_clicked', {
							logged_in: isLoggedIn,
							source: 'panel',
						} )
					)
				}
			>
				{ isLoggedIn ? translate( 'Go to Blaze' ) : translate( 'Blaze your own posts' ) }
			</Button>
		</VStack>
	);
}

function CompactJoinCta() {
	const translate = useTranslate();
	const dispatch = useDispatch();

	return (
		<p className="discover-network__cta-compact">
			{ translate( 'Where would your site sit?' ) }{ ' ' }
			<a
				href="/discover-our-network/join"
				onClick={ () =>
					dispatch(
						recordReaderTracksEvent( 'calypso_reader_discover_network_cta_clicked', {
							action: 'compact_join',
						} )
					)
				}
			>
				{ translate( 'Join the network' ) }
			</a>
		</p>
	);
}

function JoinNetworkCta() {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const track = ( action: string ) =>
		dispatch(
			recordReaderTracksEvent( 'calypso_reader_discover_network_cta_clicked', { action } )
		);

	return (
		<VStack spacing={ 3 } className="discover-network__cta">
			<h2>{ translate( 'Where would your site sit?' ) }</h2>
			<p>
				{ translate(
					'On WordPress.com your site is placed beside others writing about the same topics, so their readers can find you. You also get a free monthly Blaze allowance to promote your posts across the network.'
				) }
			</p>
			<Button
				variant="primary"
				__next40pxDefaultSize
				href="/setup/site-migration"
				onClick={ () => track( 'migrate' ) }
			>
				{ translate( 'Move to WordPress.com' ) }
			</Button>
			<Button
				variant="secondary"
				__next40pxDefaultSize
				href="/start"
				onClick={ () => track( 'signup' ) }
			>
				{ translate( 'Start a new site' ) }
			</Button>
			<Button
				variant="link"
				href="/discover-our-network/join"
				onClick={ () => track( 'learn_more' ) }
			>
				{ translate( 'How the network helps your site' ) }
			</Button>
		</VStack>
	);
}

export function NetworkSitePanel( {
	blaze,
	onBackToBlaze,
	mode,
	onModeChange,
	networkSummary,
	isOpen,
	onClose,
	site,
	topic,
	index,
	neighbours,
	suggestions,
	isLoggedIn,
	isFollowed,
	isFollowing,
	onFollow,
	onSelect,
	onTopic,
}: Props ) {
	const translate = useTranslate();

	if ( ! isOpen ) {
		return null;
	}

	let agentSummary = networkSummary;
	if ( site ) {
		agentSummary = describeSite( site, index );
	} else if ( topic ) {
		agentSummary = describeTopic( topic, index );
	}
	const stats = topic ? topicStats( topic, index ) : { sites: 0, followers: 0, links: 0 };
	const topicSites = topic
		? ( topic.siteIds.map( ( id ) => index.byId.get( id ) ).filter( Boolean ) as NetworkSite[] )
				.sort( ( a, b ) => ( b.followers ?? 0 ) - ( a.followers ?? 0 ) )
				.slice( 0, 12 )
		: [];

	const showBlazed = !! blaze && ! site;

	return (
		<aside className="discover-network__panel" aria-live="polite">
			<Button
				className="discover-network__panel-close"
				icon={ chevronRight }
				label={ translate( 'Hide panel' ) }
				onClick={ onClose }
			/>
			<div className="discover-network__modes" role="group" aria-label={ translate( 'View' ) }>
				<Button
					variant={ mode === 'details' ? 'primary' : 'secondary' }
					size="small"
					onClick={ () => onModeChange( 'details' ) }
				>
					{ translate( 'Details' ) }
				</Button>
				<Button
					variant={ mode === 'agent' ? 'primary' : 'secondary' }
					size="small"
					onClick={ () => onModeChange( 'agent' ) }
				>
					{ translate( 'Agent view' ) }
				</Button>
			</div>
			{ mode === 'agent' && <AgentView summary={ agentSummary } /> }
			{ showBlazed && mode === 'details' && (
				<BlazedPost blaze={ blaze } onSelect={ onSelect } isLoggedIn={ isLoggedIn } />
			) }
			{ site && mode === 'details' && (
				<VStack spacing={ 3 }>
					{ blaze && (
						<Button variant="link" onClick={ onBackToBlaze }>
							{ translate( '← Back to the blazed post' ) }
						</Button>
					) }
					<h2>{ site.name }</h2>
					<div className="discover-network__tags">
						{ site.cats.map( ( cat ) => (
							<button
								key={ cat }
								type="button"
								className="discover-network__tag"
								onClick={ () => onTopic( cat ) }
							>
								<span aria-hidden="true">#</span>
								{ cat }
							</button>
						) ) }
					</div>
					{ site.sample.title && (
						<p>
							<a href={ site.sample.url } target="_blank" rel="noreferrer">
								{ site.sample.title }
							</a>
						</p>
					) }
					{ isLoggedIn ? (
						<Button
							variant="primary"
							__next40pxDefaultSize
							disabled={ isFollowed || isFollowing }
							onClick={ () => onFollow( site ) }
						>
							{ isFollowed ? translate( 'Following' ) : translate( 'Follow' ) }
						</Button>
					) : (
						<Button variant="primary" __next40pxDefaultSize href="/start">
							{ translate( 'Sign up to follow' ) }
						</Button>
					) }
					{ neighbours.length > 0 && (
						<>
							<h3>{ translate( 'Writing about similar topics' ) }</h3>
							<SiteList sites={ neighbours } onSelect={ onSelect } />
						</>
					) }
				</VStack>
			) }
			{ ! showBlazed && ! site && topic && mode === 'details' && (
				<VStack spacing={ 3 }>
					<span className="discover-network__topic-kind">
						{ topic.kind === 'tag' ? translate( 'Tag' ) : translate( 'Topic' ) }
					</span>
					<h2 className="discover-network__topic-title">
						{ topic.kind === 'tag' && <span aria-hidden="true">#</span> }
						{ topic.name }
					</h2>
					<dl className="discover-network__stats">
						{ [
							[ translate( 'Sites' ), stats.sites ],
							[ translate( 'Followers' ), stats.followers ],
							[ translate( 'Connections' ), stats.links ],
						].map( ( [ label, value ] ) => (
							<div key={ String( label ) }>
								<dd>
									{ new Intl.NumberFormat( 'en', { notation: 'compact' } ).format(
										Number( value )
									) }
								</dd>
								<dt>{ label }</dt>
							</div>
						) ) }
					</dl>
					<h3>{ translate( 'Leading sites' ) }</h3>
					<SiteList sites={ topicSites } onSelect={ onSelect } />
				</VStack>
			) }
			{ mode === 'details' &&
				! showBlazed &&
				isLoggedIn &&
				suggestions.length > 0 &&
				! site &&
				! topic && (
					<VStack spacing={ 3 }>
						<h3>{ translate( 'Near the sites you follow' ) }</h3>
						<SiteList sites={ suggestions } onSelect={ onSelect } />
					</VStack>
				) }
			{ mode === 'details' && ! showBlazed && ! isLoggedIn && ! site && <JoinNetworkCta /> }
			{ mode === 'details' && ! showBlazed && ! isLoggedIn && site && <CompactJoinCta /> }
		</aside>
	);
}
