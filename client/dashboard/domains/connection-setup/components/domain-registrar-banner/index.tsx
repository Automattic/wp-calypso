import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';

interface DomainRegistrarBannerProps {
	domainName: string;
	registrar?: string | null;
	registrar_url?: string | null;
	isReseller?: boolean;
}

export default function DomainRegistrarBanner( {
	domainName,
	registrar,
	registrar_url,
	isReseller = false,
}: DomainRegistrarBannerProps ) {
	return (
		<Card>
			<CardBody>
				<Stack gap="sm" align="center" justify="space-between">
					<Text style={ { whiteSpace: 'nowrap' } }>{ domainName }</Text>
					{ registrar && (
						<Stack gap="xs" align="center" justify="flex-end">
							<Text variant="body-sm" tone="muted">
								{ __( 'Registered by' ) }
							</Text>
							{ ! isReseller && registrar_url ? (
								<Link openInNewTab href={ registrar_url }>
									{ registrar }
								</Link>
							) : (
								<Text variant="body-sm">{ registrar }</Text>
							) }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
