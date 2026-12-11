import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery, sitesQuery, userPurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { envelope, globe, layout, plugins } from '@wordpress/icons';
import EmailVerificationNotice from '../../../agency/components/email-verification-notice';
import { useAuth } from '../../../app/auth';
import ActionList from '../../../components/action-list';
import Grid from '../../../components/grid';
import OverviewCard from '../../../components/overview-card';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import RouterLinkButton from '../../../components/router-link-button';
import SiteIcon from '../../../components/site-icon';
import { OfferBanner } from '../../../offers/components/offer-banner';
import { getSiteDisplayName } from '../../../utils/site-name';
import { getSitePlanDisplayName } from '../../../utils/site-plan';
import { AiAgentCard } from './ai-agent-card';

import './style.scss';

const SOON_IN_DAYS = 30;
const SITES_SHOWN = 6;

/**
 * Where people land after signing in: home to the hosting account. What needs doing first, then
 * a summary of each area, then the sites themselves. An offer, when there is one, sits at the top.
 */
function Home() {
	const { user } = useAuth();
	const { data: sites = [], isLoading: isLoadingSites } = useQuery( sitesQuery() );
	const { data: domains, isLoading: isLoadingDomains } = useQuery( domainsQuery() );
	const { data: purchases } = useQuery( userPurchasesQuery() );
	const firstName = user.display_name?.split( ' ' )[ 0 ];

	const freeSiteCount = sites.filter( ( site ) => site.plan?.is_free ).length;
	const expiredSites = sites.filter( ( site ) => site.plan?.expired );
	// Sites someone started but never launched are still hidden from the public.
	const unlaunchedSites = sites.filter(
		( site ) =>
			site.launch_status === 'unlaunched' &&
			! site.is_deleted &&
			! site.is_wpcom_staging_site &&
			! site.is_a4a_dev_site
	);
	// Active, but it lapses unless renewed, and will not renew by itself.
	const expiringPurchaseCount = ( Array.isArray( purchases ) ? purchases : [] ).filter(
		( purchase ) => purchase.expiry_status === 'expiring'
	).length;

	// The free address every site comes with is not a domain someone owns, so it isn't counted.
	const domainList = ( Array.isArray( domains ) ? domains : [] ).filter(
		( domain ) => domain.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
	);
	const soon = Date.now() + SOON_IN_DAYS * 24 * 60 * 60 * 1000;
	const expiringCount = domainList.filter(
		( domain ) => domain.expiry && new Date( domain.expiry ).getTime() < soon
	).length;

	return (
		<PageLayout
			header={
				<PageHeader
					title={
						/* translators: %s is the person's first name */
						firstName ? sprintf( __( 'Welcome back, %s' ), firstName ) : __( 'Welcome back' )
					}
				/>
			}
		>
			<VStack spacing={ 8 }>
				<EmailVerificationNotice />
				<OfferBanner />

				<div className="dashboard-home__spotlight">
					<ActionList title={ __( 'Needs your attention' ) }>
						{ expiredSites.slice( 0, 3 ).map( ( site ) => (
							<ActionList.ActionItem
								key={ site.ID }
								title={
									/* translators: %s is the name of a site */
									sprintf( __( 'The plan on %s has expired' ), getSiteDisplayName( site ) )
								}
								description={ __( 'Renew it to switch its features back on.' ) }
								actions={
									<RouterLinkButton
										variant="primary"
										to="/sites/$siteSlug/offers"
										params={ { siteSlug: site.slug } }
									>
										{ __( 'Renew' ) }
									</RouterLinkButton>
								}
							/>
						) ) }
						{ unlaunchedSites.length > 0 && (
							<ActionList.ActionItem
								title={
									unlaunchedSites.length === 1
										? sprintf(
												/* translators: %s is the name of a site */
												__( '%s hasn’t launched yet' ),
												getSiteDisplayName( unlaunchedSites[ 0 ] )
											)
										: sprintf(
												/* translators: %d is a number of sites */
												__( '%d sites haven’t launched yet' ),
												unlaunchedSites.length
											)
								}
								description={ __( 'Until you launch, nobody else can see them.' ) }
								actions={
									unlaunchedSites.length === 1 ? (
										<RouterLinkButton
											variant="primary"
											to="/sites/$siteSlug/settings/site-visibility"
											params={ { siteSlug: unlaunchedSites[ 0 ].slug } }
										>
											{ __( 'Launch' ) }
										</RouterLinkButton>
									) : (
										<RouterLinkButton variant="secondary" to="/sites">
											{ __( 'Review' ) }
										</RouterLinkButton>
									)
								}
							/>
						) }
						{ expiringPurchaseCount > 0 && (
							<ActionList.ActionItem
								title={ sprintf(
									/* translators: %d is a number of subscriptions */
									_n(
										'%d subscription is about to lapse',
										'%d subscriptions are about to lapse',
										expiringPurchaseCount
									),
									expiringPurchaseCount
								) }
								description={ __(
									'They won’t renew on their own. Renew them to keep what they include.'
								) }
								actions={
									<RouterLinkButton variant="secondary" to="/me/billing/purchases">
										{ __( 'Renew' ) }
									</RouterLinkButton>
								}
							/>
						) }
						{ expiringCount > 0 && (
							<ActionList.ActionItem
								title={ sprintf(
									/* translators: %d is a number of domains */
									_n( '%d domain is expiring soon', '%d domains are expiring soon', expiringCount ),
									expiringCount
								) }
								description={ __( 'Renew them so your sites stay reachable.' ) }
								actions={
									<RouterLinkButton variant="secondary" to="/domains">
										{ __( 'Review' ) }
									</RouterLinkButton>
								}
							/>
						) }
					</ActionList>
					<AiAgentCard siteSlug={ sites[ 0 ]?.slug } />
				</div>

				<Grid templateColumns="repeat( auto-fill, minmax( 240px, 1fr ) )" gap="xl">
					<OverviewCard
						icon={ layout }
						title={ __( 'Sites' ) }
						isLoading={ isLoadingSites }
						heading={ sprintf(
							/* translators: %d is a number of sites */
							_n( '%d site', '%d sites', sites.length ),
							sites.length
						) }
						description={
							freeSiteCount > 0
								? sprintf(
										/* translators: %d is a number of sites */
										_n( '%d on a free plan', '%d on a free plan', freeSiteCount ),
										freeSiteCount
									)
								: __( 'Manage everything you’ve built.' )
						}
						link="/sites"
					/>
					<OverviewCard
						icon={ globe }
						title={ __( 'Domains' ) }
						isLoading={ isLoadingDomains }
						heading={ sprintf(
							/* translators: %d is a number of domains */
							_n( '%d domain', '%d domains', domainList.length ),
							domainList.length
						) }
						description={
							expiringCount > 0
								? sprintf(
										/* translators: %d is a number of domains */
										_n( '%d expiring soon', '%d expiring soon', expiringCount ),
										expiringCount
									)
								: __( 'Everything is up to date.' )
						}
						intent={ expiringCount > 0 ? 'warning' : undefined }
						link="/domains"
					/>
					<OverviewCard
						icon={ envelope }
						title={ __( 'Emails' ) }
						heading={ __( 'Mailboxes' ) }
						description={ __( 'Professional email on your domains.' ) }
						link="/emails"
					/>
					<OverviewCard
						icon={ plugins }
						title={ __( 'Plugins' ) }
						heading={ __( 'Plugins' ) }
						description={ __( 'Keep plugins up to date across your sites.' ) }
						link="/plugins/manage"
					/>
				</Grid>

				{ sites.length > 0 && (
					<section className="dashboard-home__sites">
						<div className="dashboard-home__sites-header">
							<h2>{ __( 'Your sites' ) }</h2>
							<RouterLinkButton to="/sites" variant="link">
								{ __( 'View all' ) }
							</RouterLinkButton>
						</div>
						<Grid templateColumns="repeat( auto-fill, minmax( 280px, 1fr ) )" gap="lg">
							{ sites.slice( 0, SITES_SHOWN ).map( ( site ) => (
								<Link
									key={ site.ID }
									className="dashboard-home__site"
									to="/sites/$siteSlug"
									params={ { siteSlug: site.slug } }
								>
									<SiteIcon site={ site } size={ 44 } />
									<span className="dashboard-home__site-text">
										<strong>{ getSiteDisplayName( site ) }</strong>
										<small>{ site.slug }</small>
									</span>
									<span className="dashboard-home__site-plan">
										{ getSitePlanDisplayName( site ) }
									</span>
								</Link>
							) ) }
						</Grid>
					</section>
				) }
			</VStack>
		</PageLayout>
	);
}

export default Home;
