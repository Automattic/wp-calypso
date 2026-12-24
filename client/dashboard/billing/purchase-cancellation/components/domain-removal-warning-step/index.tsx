import { domainQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Heading } from '../../../../components/heading';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import type { Purchase } from '@automattic/api-core';

interface DomainRemovalWarningStepProps {
	purchase: Purchase;
	onContinue: () => void;
	onCancel: () => void;
	isLoading?: boolean;
}

export default function DomainRemovalWarningStep( {
	purchase,
	onContinue,
	onCancel,
	isLoading = false,
}: DomainRemovalWarningStepProps ) {
	const domainName = purchase.meta || purchase.product_name;
	const { data: domain } = useQuery( {
		...domainQuery( domainName ),
		enabled: Boolean( domainName ),
	} );

	const canTransfer = domain?.can_transfer_to_any_user || domain?.can_transfer_to_other_site;

	return (
		<Stack direction="column" gap="2xl">
			<Stack direction="column" gap="md">
				<Heading level={ 3 } variant="heading-xl">
					{ sprintf(
						/* translators: %(domainName)s is the domain name */
						__( 'Delete %(domainName)s' ),
						{
							domainName,
						}
					) }
				</Heading>

				<Text>
					{ __(
						'Deleting a domain will make all services connected to it unreachable, including your email and website. It will also make the domain available for someone else to register.'
					) }
				</Text>

				{ domain?.is_gravatar_domain && (
					<Text>
						{ __(
							'This domain is provided at no cost for the first year for use with your Gravatar profile. This offer is limited to one free domain per user. If you cancel this domain, you will have to pay the standard price to register another domain for your Gravatar profile.'
						) }
					</Text>
				) }

				<Text>
					{ canTransfer
						? createInterpolateElement(
								/* translators: <domainName /> is the domain name */
								__(
									'If you want to use <domainName/> with another provider you can <moveLink>move it to another service</moveLink> or <transferLink>transfer it to another provider</transferLink>.'
								),
								{
									domainName: <strong>{ domainName }</strong>,
									moveLink: (
										<RouterLinkButton
											variant="link"
											to="/domains/$domainName"
											params={ { domainName } }
										/>
									),
									transferLink: (
										<RouterLinkButton
											variant="link"
											to="/domains/$domainName/transfer"
											params={ { domainName } }
										/>
									),
								}
							)
						: createInterpolateElement(
								/* translators: <domainName /> is the domain name */
								__(
									'If you want to use <domainName/> with another provider you can <moveLink>move it to another service</moveLink>.'
								),
								{
									domainName: <strong>{ domainName }</strong>,
									moveLink: (
										<RouterLinkButton
											variant="link"
											to="/domains/$domainName"
											params={ { domainName } }
										/>
									),
								}
							) }
				</Text>

				<Text>{ __( 'Do you still want to continue with deleting your domain?' ) }</Text>
			</Stack>

			<ButtonStack justify="flex-start">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					onClick={ onCancel }
					disabled={ isLoading }
				>
					{ _x( 'Cancel', 'Deny this change and return to the previous screen' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onContinue }
					disabled={ isLoading }
				>
					{ _x( 'Continue', 'Accept this change and continue with this action' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
