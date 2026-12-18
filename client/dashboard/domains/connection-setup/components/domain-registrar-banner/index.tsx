import { __experimentalText as Text } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';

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
					<Text size="medium" style={ { whiteSpace: 'nowrap' } }>
						{ domainName }
					</Text>
					{ registrar && (
						<Stack gap="xs" align="center" justify="flex-end">
							<Text variant="muted" size="small">
								{ __( 'Registered by' ) }
							</Text>
							{ ! isReseller && registrar_url ? (
								<Link openInNewTab href={ registrar_url }>
									{ registrar }
								</Link>
							) : (
								<Text size="small">{ registrar }</Text>
							) }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
