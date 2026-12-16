import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, search, globe } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import { useAnalytics } from '../../../../app/analytics';
import { getCurrentDashboard } from '../../../../app/routing';
import EmptyState from '../../../../components/empty-state';
import { wpcomLink } from '../../../../utils/link';

function SearchDomainsActionItem( { url }: { url: string } ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<EmptyState.ActionItem
			title={ __( 'Search domain names' ) }
			description={ __( 'Find and register the perfect domain for your brand.' ) }
			decoration={ <Icon icon={ search } size={ 24 } /> }
			actions={
				<Button
					variant="secondary"
					href={ addQueryArgs( wpcomLink( url ), { dashboard: getCurrentDashboard() } ) }
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_domains_empty_state_action_click', {
							action: 'search-domains',
						} )
					}
					size="compact"
					__next40pxDefaultSize
				>
					{ __( 'Search domains' ) }
				</Button>
			}
		/>
	);
}

function TransferDomainActionItem() {
	const { recordTracksEvent } = useAnalytics();

	return (
		<EmptyState.ActionItem
			title={ __( 'Transfer a domain you already own' ) }
			description={ __( 'Move your domain to WordPress.com and manage everything in one place.' ) }
			decoration={ <Icon icon={ globe } size={ 24 } /> }
			actions={
				<Button
					variant="secondary"
					href={ wpcomLink( '/setup/domain-transfer' ) }
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_domains_empty_state_action_click', {
							action: 'transfer-domain',
						} )
					}
					size="compact"
					__next40pxDefaultSize
				>
					{ __( 'Start transfer' ) }
				</Button>
			}
		/>
	);
}

export default function EmptyDomainsStateActions() {
	return (
		<EmptyState.ActionList>
			<SearchDomainsActionItem url="/start/domain" />
			<TransferDomainActionItem />
		</EmptyState.ActionList>
	);
}
