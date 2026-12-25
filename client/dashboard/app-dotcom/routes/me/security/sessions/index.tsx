import { webSessionsInfiniteQuery } from '@automattic/api-queries';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Fragment } from 'react';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { useIntlLocale } from '../../../../../app/locale';
import { Card, CardBody, CardDivider, CardFooter } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { Text } from '../../../../../components/text';
import { securitySessionsRoute } from './route';

function ActiveSessions() {
	const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
		useSuspenseInfiniteQuery( webSessionsInfiniteQuery() );
	const locale = useIntlLocale();
	const dateFormat = new Intl.DateTimeFormat( locale, { dateStyle: 'medium', timeStyle: 'short' } );
	const countries = new Intl.DisplayNames( locale, { type: 'region' } );
	const sessions = data.pages
		.flatMap( ( page ) => page.sessions )
		.filter( ( session ) => session.active && Date.parse( session.expires_at ) > Date.now() );

	return (
		<Card>
			{ ! sessions.length && (
				<CardBody>
					<Text>{ __( 'No active web sessions found.' ) }</Text>
				</CardBody>
			) }
			{ sessions.map( ( session, index ) => {
				const { device, country_code, region, login_at } = session;
				const country =
					country_code && /^[a-z]{2}$/i.test( country_code ) ? countries.of( country_code ) : null;
				const location = [ region, country ].filter( Boolean ).join( ', ' );
				return (
					<Fragment key={ index }>
						{ index > 0 && <CardDivider /> }
						<CardBody>
							<Stack direction="column" gap="xs">
								<Text variant="heading-sm">
									{ sprintf(
										/* translators: 1: browser name and version, 2: operating system. */
										__( '%1$s on %2$s' ),
										device.browser
											? [ device.browser, device.version ].filter( Boolean ).join( ' ' )
											: __( 'Unknown browser' ),
										device.platform || __( 'Unknown device' )
									) }
								</Text>
								<Text>{ location || __( 'Location unavailable' ) }</Text>
								<Text tone="muted">
									{ login_at
										? sprintf(
												/* translators: %s: date and time of sign-in. */
												__( 'Signed in %s' ),
												dateFormat.format( new Date( login_at ) )
											)
										: __( 'Sign-in time unavailable' ) }
								</Text>
							</Stack>
						</CardBody>
					</Fragment>
				);
			} ) }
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
		</Card>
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
