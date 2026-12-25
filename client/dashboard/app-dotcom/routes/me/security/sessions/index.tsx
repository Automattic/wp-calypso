import { webSessionsInfiniteQuery } from '@automattic/api-queries';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Button, Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { DataViews } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { desktop, globe, mobile, tablet } from '@wordpress/icons';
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

function getDeviceIcon( platform: string ) {
	switch ( platform ) {
		case 'iPhone':
		case 'iPod':
		case 'Android':
		case 'Windows Phone':
			return mobile;
		case 'iPad':
		case 'Kindle Fire':
			return tablet;
		case 'macOS':
		case 'Windows':
		case 'Linux':
		case 'Chrome OS':
			return desktop;
		default:
			return globe;
	}
}

const fields = [
	{
		id: 'icon',
		render: ( { item }: { item: { device: string } } ) => (
			<Stack align="center" justify="center" style={ { width: '100%', height: '100%' } }>
				<Icon icon={ getDeviceIcon( item.device ) } size={ 24 } />
			</Stack>
		),
	},
	{ id: 'browser', label: __( 'Browser' ) },
	{ id: 'device', label: __( 'Devices' ) },
	{ id: 'location', label: __( 'Locations' ) },
	{ id: 'login', label: __( 'Signed in' ) },
].map( ( field ) => ( { ...field, enableSorting: false, enableHiding: false } ) );

function ActiveSessions() {
	const isNarrow = useViewportMatch( 'xlarge', '<' );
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
			const platform = device.platform === 'Macintosh' ? 'macOS' : device.platform;
			const browser =
				device.browser &&
				[ device.browser, device.version?.split( '.' )[ 0 ] ].filter( Boolean ).join( ' ' );
			return {
				id: String( index ),
				device: platform || browser || __( 'Unknown device' ),
				browser: platform ? browser : null,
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
				actions={ [
					{
						id: 'logout',
						label: __( 'Log out' ),
						disabled: true,
						isPrimary: true,
						callback: () => {},
					},
				] }
				view={ {
					titleField: 'device',
					descriptionField: 'browser',
					showDescription: true,
					mediaField: 'icon',
					showMedia: true,
					fields: [ 'location', 'login' ],
					...( isNarrow
						? { type: 'list' as const }
						: {
								type: 'table' as const,
								layout: {
									enableMoving: false,
									aspectRatio: '1/1',
									styles: { location: { width: '28%' }, login: { width: '25%' } },
								},
							} ),
				} }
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
			size={ twoStepEnabled ? 'large' : 'small' }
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
