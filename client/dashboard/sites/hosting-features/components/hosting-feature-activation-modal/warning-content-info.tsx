import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import InlineSupportLink from '../../../../components/inline-support-link';
import { Text } from '../../../../components/text';
import type {
	AutomatedTransferEligibilityWarning,
	AutomatedTransferEligibilityWarningDomainNames,
} from '@automattic/api-core';

function splitDomainName( domainName: string ) {
	const parts = domainName.split( '.' );
	const first = parts.shift();
	const rest = '.' + parts.join( '.' );
	return { first, rest };
}

function DomainNames( { names }: { names: AutomatedTransferEligibilityWarningDomainNames } ) {
	const items = [
		{
			label: splitDomainName( names.current ),
			badgeLabel: __( 'current' ),
			intent: 'none' as const,
		},
		{
			label: splitDomainName( names.new ),
			badgeLabel: __( 'new' ),
			intent: 'stable' as const,
		},
	];

	return (
		<Stack direction="column" gap="sm" className="hosting-feature-activation-modal__domains">
			{ items.map( ( item, index ) => (
				<Stack
					gap="sm"
					align="center"
					justify="space-between"
					key={ index }
					className="hosting-feature-activation-modal__domain"
				>
					<Stack align="center" justify="flex-start">
						<Text
							as="span"
							style={ {
								overflow: 'hidden',
								textOverflow: 'ellipsis',
								whiteSpace: 'nowrap',
							} }
						>
							{ item.label.first }
						</Text>
						<Text as="span" style={ { flexShrink: 0 } }>
							{ item.label.rest }
						</Text>
					</Stack>
					<Badge intent={ item.intent } style={ { flexShrink: 0 } }>
						{ item.badgeLabel }
					</Badge>
				</Stack>
			) ) }
		</Stack>
	);
}

export function WarningContentInfo( {
	warnings,
}: {
	warnings: AutomatedTransferEligibilityWarning;
} ) {
	return (
		<Stack direction="column" gap="sm">
			{ Object.keys( warnings ).map( ( type ) => {
				const warningsByType = warnings[ type as keyof AutomatedTransferEligibilityWarning ];
				if ( ! warningsByType.length ) {
					return null;
				}

				return warningsByType.map( ( warning ) => (
					<Stack direction="column" gap="xl" key={ warning.id }>
						<Text>
							{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
							{ warning.domain_names ? (
								<span>
									{ createInterpolateElement(
										__(
											'<strong>Your site’s address will change</strong> to the one below, and links to your old address will redirect automatically. The new address is intended for temporary use and isn’t indexed by search engines. Once the move is complete, <strong>add a custom domain so your site can be indexed</strong>.'
										),
										{ strong: <strong /> }
									) }
								</span>
							) : (
								<span
									// eslint-disable-next-line react/no-danger
									dangerouslySetInnerHTML={ { __html: warning.description } }
								/>
							) }
							{ warning.support_url && (
								<>
									{ ' ' }
									<InlineSupportLink
										supportLink={ warning.support_url }
										supportPostId={ warning.support_post_id }
									>
										{ __( 'Learn more' ) }
									</InlineSupportLink>
									.
								</>
							) }
						</Text>
						{ warning.domain_names && <DomainNames names={ warning.domain_names } /> }
					</Stack>
				) );
			} ) }
		</Stack>
	);
}
