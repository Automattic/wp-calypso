import { Button, ToggleControl, __experimentalHStack as HStack } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronUp } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useCallback, useMemo, useState } from 'react';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { getAbilitiesForToolType } from '../../utils';
import type { RecordTracksEvent } from '../../types';
import type { McpToolType } from '../../utils';
import type {
	McpAvailableAbility,
	McpAvailableCategory,
	McpSettings,
	McpSettingsUpdate,
} from '@automattic/api-core';

// Abilities with an unknown category bucket here, shown under "Other" so none are dropped.
const UNCATEGORIZED_SLUG = '__uncategorized__';

// TODO: The settings endpoint returns categories without a description, so we
// fill them in here. Once it sends one, add `description` to McpAvailableCategory,
// prefer that value, and delete this map. A slug missing from this map simply
// renders without a description.
const CATEGORY_DESCRIPTIONS: Record< string, string > = {
	'agencies-profile': __( 'Your agency profile, team members, and partner tier progress.' ),
	'agencies-sites': __( 'Browse the sites your agency manages and their full records.' ),
	'agencies-site-ops': __(
		'Health, uptime, security scans, plugins, and tags across your managed sites.'
	),
	'agencies-migrations': __( 'Migration jobs, their current status, and incentive participation.' ),
	'agencies-commissions': __(
		'Referral and WooPayments earnings, upcoming payouts, and client referrals.'
	),
	'agencies-billing': __( 'Charges, invoices, and upcoming subscription renewals.' ),
	'agencies-knowledge-base': __( 'Search and read Automattic for Agencies help articles.' ),
	'agencies-feedback': __(
		'Send feedback about the MCP tools to the Automattic for Agencies team.'
	),
};

interface CategoryGroup {
	slug: string;
	label: string;
	description?: string;
	abilities: McpAvailableAbility[];
}

function groupAbilitiesByCategory(
	abilities: McpAvailableAbility[],
	categories: McpAvailableCategory[]
): CategoryGroup[] {
	const bySlug = new Map< string, McpAvailableAbility[] >();
	for ( const ability of abilities ) {
		const slug = ability.category || UNCATEGORIZED_SLUG;
		const bucket = bySlug.get( slug ) ?? [];
		bucket.push( ability );
		bySlug.set( slug, bucket );
	}

	const groups: CategoryGroup[] = [];
	for ( const category of categories ) {
		const bucket = bySlug.get( category.slug );
		if ( bucket && bucket.length > 0 ) {
			groups.push( {
				slug: category.slug,
				label: category.label,
				description: CATEGORY_DESCRIPTIONS[ category.slug ],
				abilities: bucket,
			} );
			bySlug.delete( category.slug );
		}
	}

	const leftovers: McpAvailableAbility[] = [];
	for ( const bucket of bySlug.values() ) {
		leftovers.push( ...bucket );
	}
	if ( leftovers.length > 0 ) {
		groups.push( { slug: UNCATEGORIZED_SLUG, label: __( 'Other' ), abilities: leftovers } );
	}

	return groups;
}

function toPayload( abilities: McpAvailableAbility[], enabled: boolean ) {
	const payload: Record< string, boolean > = {};
	for ( const ability of abilities ) {
		payload[ ability.name ] = enabled;
	}
	return payload;
}

interface McpToolsProps {
	toolType: McpToolType;
	settings: McpSettings | undefined;
	isSaving?: boolean;
	onSave: ( update: McpSettingsUpdate ) => void;
	recordTracksEvent?: RecordTracksEvent;
}

export default function McpTools( {
	toolType,
	settings,
	isSaving,
	onSave,
	recordTracksEvent: record = () => {},
}: McpToolsProps ) {
	const isDesktop = useViewportMatch( 'medium' );
	const [ openGroups, setOpenGroups ] = useState( () => new Set< string >() );

	const recordTracksEvent: RecordTracksEvent = useCallback(
		( eventName, properties ) => record( eventName, { ...properties, tool_type: toolType } ),
		[ record, toolType ]
	);

	const abilities = useMemo(
		() => getAbilitiesForToolType( settings?.available_abilities ?? [], toolType ),
		[ settings?.available_abilities, toolType ]
	);
	const categories = useMemo(
		() => settings?.available_categories ?? [],
		[ settings?.available_categories ]
	);
	const groups = useMemo(
		() => groupAbilitiesByCategory( abilities, categories ),
		[ abilities, categories ]
	);

	const toggleGroupOpen = useCallback(
		( group: CategoryGroup ) => {
			const next = new Set( openGroups );
			const willBeOpen = ! next.has( group.slug );
			if ( willBeOpen ) {
				next.add( group.slug );
			} else {
				next.delete( group.slug );
			}
			recordTracksEvent( 'calypso_a4a_ai_mcp_category_expanded', {
				category: group.slug,
				is_open: willBeOpen,
			} );
			setOpenGroups( next );
		},
		[ openGroups, recordTracksEvent ]
	);

	const onToggleAbility = useCallback(
		( abilityName: string, next: boolean ) => {
			recordTracksEvent( 'calypso_a4a_ai_mcp_ability_toggled', {
				ability_name: abilityName,
				enabled: next,
			} );
			onSave( { abilities: { [ abilityName ]: next } } );
		},
		[ onSave, recordTracksEvent ]
	);

	const onToggleCategory = useCallback(
		( group: CategoryGroup, next: boolean ) => {
			recordTracksEvent( 'calypso_a4a_ai_mcp_category_toggled', {
				category: group.slug,
				enabled: next,
				ability_count: group.abilities.length,
			} );
			onSave( { abilities: toPayload( group.abilities, next ) } );
		},
		[ onSave, recordTracksEvent ]
	);

	const onToggleAll = useCallback(
		( next: boolean ) => {
			recordTracksEvent( 'calypso_a4a_ai_mcp_enable_all_toggled', {
				enabled: next,
				ability_count: abilities.length,
			} );
			onSave( { abilities: toPayload( abilities, next ) } );
		},
		[ abilities, onSave, recordTracksEvent ]
	);

	const allEnabled = abilities.length > 0 && abilities.every( ( ability ) => ability.enabled );

	if ( ! abilities.length ) {
		return (
			<Card>
				<CardBody>
					<Text tone="muted">
						{ toolType === 'write'
							? __( 'No write tools are available for your account.' )
							: __( 'No read tools are available for your account.' ) }
					</Text>
				</CardBody>
			</Card>
		);
	}

	return (
		<Stack direction="column" gap="lg">
			<Card>
				<CardBody>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ allEnabled }
						disabled={ isSaving }
						label={ <Text variant="heading-md">{ __( 'Enable all' ) }</Text> }
						onChange={ onToggleAll }
					/>
				</CardBody>
			</Card>

			<Stack direction="column" gap="md">
				{ groups.map( ( group ) => {
					const allGroupEnabled = group.abilities.every( ( ability ) => ability.enabled );
					const isOpen = openGroups.has( group.slug );

					return (
						<Card key={ group.slug }>
							<CardBody>
								<HStack
									justify="space-between"
									alignment={ isDesktop ? 'center' : 'flex-start' }
									spacing={ 4 }
									direction={ isDesktop ? 'row' : 'column' }
								>
									<Stack direction="column" gap="xs" style={ { flex: 1, minWidth: 0 } }>
										<Heading level={ 3 } variant="heading-md" truncate>
											{ group.label }
										</Heading>
										{ group.description && (
											<Text variant="body-sm" tone="muted">
												{ group.description }
											</Text>
										) }
									</Stack>
									<Stack gap="sm" align="center" justify="flex-end">
										<ToggleControl
											__nextHasNoMarginBottom
											checked={ allGroupEnabled }
											disabled={ isSaving }
											label={ __( 'Enable all' ) }
											/* translators: %s is a tool category name, e.g. "Sites" */
											aria-label={ sprintf( __( 'Enable all %s tools' ), group.label ) }
											onChange={ ( next: boolean ) => onToggleCategory( group, next ) }
										/>
										<Button
											icon={ isOpen ? chevronUp : chevronDown }
											label={
												isOpen
													? /* translators: %s is a tool category name, e.g. "Sites" */
														sprintf( __( 'Hide %s tools' ), group.label )
													: /* translators: %s is a tool category name, e.g. "Sites" */
														sprintf( __( 'Show %s tools' ), group.label )
											}
											aria-expanded={ isOpen }
											onClick={ () => toggleGroupOpen( group ) }
										/>
									</Stack>
								</HStack>
							</CardBody>
							{ isOpen && (
								<>
									<CardDivider style={ { borderColor: 'var(--color-border-subtle)' } } />
									<CardBody>
										<Stack direction="column" gap="lg">
											{ group.abilities.map( ( ability ) => (
												<ToggleControl
													__nextHasNoMarginBottom
													key={ ability.name }
													checked={ ability.enabled }
													disabled={ isSaving }
													label={ ability.title }
													help={ ability.description }
													onChange={ ( next: boolean ) => onToggleAbility( ability.name, next ) }
												/>
											) ) }
										</Stack>
									</CardBody>
								</>
							) }
						</Card>
					);
				} ) }
			</Stack>
		</Stack>
	);
}
