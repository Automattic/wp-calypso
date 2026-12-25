import { webSessionsInfiniteQuery } from '@automattic/api-queries';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataViews } from '@wordpress/dataviews';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useIntlLocale } from '../../../../../app/locale';
import { Card, CardBody, CardFooter } from '../../../../../components/card';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { Text } from '../../../../../components/text';
import { securitySessionsRoute } from './route';

const fields = [
	{ id: 'device', label: __( 'Browser and device' ) },
	{ id: 'location', label: __( 'Approximate location' ) },
	{ id: 'login', label: __( 'Signed in' ) },
].map( ( field ) => ( { ...field, enableSorting: false, enableHiding: false } ) );

function ActiveSessions() {
	const isMobile = useViewportMatch( 'medium', '<' );
	const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
		useSuspenseInfiniteQuery( webSessionsInfiniteQuery() );
	const locale = useIntlLocale();
	const dateFormat = new Intl.DateTimeFormat( locale, { dateStyle: 'medium', timeStyle: 'short' } );
	const countries = new Intl.DisplayNames( locale, { type: 'region' } );
	const sessions = data.pages
		.flatMap( ( page ) => page.sessions )
		.filter( ( session ) => session.active && Date.parse( session.expires_at ) > Date.now() )
		.map( ( { device, country_code, region, login_at }, index ) => {
			const country =
				country_code && /^[a-z]{2}$/i.test( country_code ) ? countries.of( country_code ) : null;
			return {
				id: String( index ),
				device: sprintf(
					/* translators: 1: browser name and version, 2: operating system. */
					__( '%1$s on %2$s' ),
					device.browser
						? [ device.browser, device.version ].filter( Boolean ).join( ' ' )
						: __( 'Unknown browser' ),
					device.platform || __( 'Unknown device' )
				),
				location:
					[ region, country ].filter( Boolean ).join( ', ' ) || __( 'Location unavailable' ),
				login: login_at
					? dateFormat.format( new Date( login_at ) )
					: __( 'Sign-in time unavailable' ),
			};
		} );

	return (
		<DataViewsCard>
			<DataViews
				data={ sessions }
				fields={ fields }
				view={
					isMobile
						? {
								type: 'list',
								titleField: 'device',
								descriptionField: 'location',
								fields: [ 'login' ],
							}
						: {
								type: 'table',
								titleField: 'device',
								fields: [ 'location', 'login' ],
								layout: { enableMoving: false },
							}
				}
				defaultLayouts={ { table: {}, list: {} } }
				onChangeView={ () => {} }
				paginationInfo={ { totalItems: sessions.length, totalPages: 1 } }
				empty={ __( 'No active web sessions found.' ) }
			>
				<DataViews.Layout />
			</DataViews>
			{ hasNextPage && (
				<CardFooter>
					<Button
						variant="secondary"
						onClick={ () => fetchNextPage() }
						isBusy={ isFetchingNextPage }
						disabled={ isFetchingNextPage }
					>
						{ isFetchNextPageError ? __( 'Retry loading sessions' ) : __( 'Load more sessions' ) }
					</Button>
				</CardFooter>
			) }
		</DataViewsCard>
	);
}

export default function SecuritySessionsScreen() {
	const { twoStepEnabled } = securitySessionsRoute.useLoaderData();
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Active sessions' ) }
					description={ __(
						'Review the browsers signed in to your account. Locations are approximate and may be affected by a VPN.'
					) }
				/>
			}
		>
			{ twoStepEnabled ? (
				<ActiveSessions />
			) : (
				<Card>
					<CardBody>
						<Stack direction="column" gap="md" align="flex-start">
							<Text>
								{ __( 'Enable two-step authentication to review your active sessions.' ) }
							</Text>
							<RouterLinkButton variant="primary" to="/me/security/two-step-auth">
								{ __( 'Set up two-step authentication' ) }
							</RouterLinkButton>
						</Stack>
					</CardBody>
				</Card>
			) }
		</PageLayout>
	);
}
