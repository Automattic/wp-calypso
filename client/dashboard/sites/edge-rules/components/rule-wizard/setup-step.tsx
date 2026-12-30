import { Button, CheckboxControl, RadioControl, SelectControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Notice } from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import {
	MAX_REMOVED_HEADERS,
	getHeaderNameError,
	getHeaderRisks,
	isHeaderRule,
} from '../../utils/headers';
import { isIpInRange } from '../../utils/ip';
import {
	getListValueError,
	getQueryParameterError,
	joinList,
	splitList,
} from '../../utils/list-values';
import {
	MAX_ALLOWLIST_IPS,
	getMinConditions,
	takesConditionGroups,
	takesConditions,
} from '../../utils/rule-form';
import ConditionBuilder from '../condition-builder';
import FieldError from '../field-error';
import ListField from '../list-field';
import TextField from '../text-field';
import SimpleConditions, { OldPathField, getSimpleFormTitle } from './simple-conditions';
import type { RuleFormData } from '../../utils/rule-form';
import type { SimpleForm } from '../../utils/simple-form';
import type { EdgeRuleCatalogEntry, EdgeRuleMatchers } from '@automattic/api-core';

interface SetupStepProps {
	data: RuleFormData;
	entry: EdgeRuleCatalogEntry;
	matchers: EdgeRuleMatchers[ 'fields' ];
	domains: string[];
	isEditing: boolean;
	isEdgeCacheOff: boolean;
	/**
	 * The visitor's IP address, offered for an allowlist.
	 */
	visitorIp?: string;
	/**
	 * Rule types the visitor can switch between, when the preset they chose has several.
	 */
	ruleKeyOptions?: string[];
	/**
	 * The form to show instead of the condition builder.
	 */
	simpleForm: SimpleForm | null;
	errors: Record< string, string >;
	disabled?: boolean;
	onChange: ( edits: Partial< RuleFormData > ) => void;
	onOpenBuilder: () => void;
}

function getSchemaEnum< T >( entry: EdgeRuleCatalogEntry, property: string ): T[] | undefined {
	const properties = entry.input_schema?.properties as Record< string, { enum?: T[] } > | undefined;
	return properties?.[ property ]?.enum;
}

function getStatusCodeLabel( code: number ) {
	switch ( code ) {
		case 301:
			return __( '301: Moved permanently' );
		case 302:
			return __( '302: Found (temporary)' );
		case 307:
			return __( '307: Temporary, keeps the request method' );
		case 308:
			return __( '308: Permanent, keeps the request method' );
		default:
			return String( code );
	}
}

function RedirectSettings( {
	data,
	entry,
	simpleForm,
	errors,
	disabled,
	onChange,
}: SetupStepProps ) {
	const statusCodes = getSchemaEnum< number >( entry, 'status_code' ) ?? [ 301, 302, 307, 308 ];
	const targetProps = {
		placeholder: '/new-page/',
		value: data.targetUrl,
		error: errors.target_url,
		disabled,
		onChange: ( targetUrl: string ) => onChange( { targetUrl } ),
	};
	return (
		<Stack direction="column" gap="lg">
			{ simpleForm ? (
				<div className="edge-rule-wizard__addresses">
					<OldPathField
						condition={ data.conditions[ 0 ] }
						errors={ errors }
						disabled={ disabled }
						onChange={ ( condition ) => onChange( { conditions: [ condition ] } ) }
					/>
					<TextField
						label={ __( 'New address' ) }
						help={ __( 'A path on this site, or a full URL that starts with https://.' ) }
						{ ...targetProps }
					/>
				</div>
			) : (
				<TextField
					label={ __( 'Redirect to' ) }
					help={ __(
						'A full URL, such as https://example.com/new-page/, or a path on this site, such as /new-page/.'
					) }
					{ ...targetProps }
				/>
			) }
			<Stack direction="column" gap="xs">
				<SelectControl
					label={ __( 'Redirect type' ) }
					value={ String( data.statusCode ) }
					options={ statusCodes.map( ( code ) => ( {
						value: String( code ),
						label: getStatusCodeLabel( code ),
					} ) ) }
					disabled={ disabled }
					onChange={ ( value ) => onChange( { statusCode: Number( value ) } ) }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				<FieldError message={ errors.status_code } />
			</Stack>
			<Stack direction="column" gap="xs">
				<CheckboxControl
					label={ __( 'Keep the query string' ) }
					help={ __( 'Add the original request’s query string to the new URL.' ) }
					checked={ data.preserveQuery }
					disabled={ disabled }
					onChange={ ( preserveQuery ) => onChange( { preserveQuery } ) }
					__nextHasNoMarginBottom
				/>
				<FieldError message={ errors.preserve_query } />
			</Stack>
		</Stack>
	);
}

function RewriteSettings( { data, errors, disabled, onChange }: SetupStepProps ) {
	return (
		<Stack direction="column" gap="lg">
			<TextField
				label={ __( 'Path' ) }
				placeholder="/new-page/"
				help={ __(
					'A path on this site, such as /new-page/. Leave it empty to keep the original path.'
				) }
				value={ data.path }
				error={ errors.path }
				disabled={ disabled }
				onChange={ ( path ) => onChange( { path } ) }
			/>
			<TextField
				label={ __( 'Query string' ) }
				placeholder="lang=en"
				help={ __(
					'Without the question mark, such as lang=en. Leave it empty to keep the original query string.'
				) }
				value={ data.query }
				error={ errors.query }
				disabled={ disabled }
				onChange={ ( query ) => onChange( { query } ) }
			/>
			<Notice variant="warning" title={ __( 'A wrong path can break pages' ) }>
				{ __(
					'Visitors see an error if the new path doesn’t exist. If your site redirects the new path back to the original address, they get stuck in a loop.'
				) }
			</Notice>
		</Stack>
	);
}

function getHeaderOperationOption( value: string, isRequest: boolean ) {
	switch ( value ) {
		case 'set':
			return {
				value,
				label: __( 'Set a header' ),
				description: __( 'Add the header, or replace its value.' ),
			};
		case 'remove':
			return {
				value,
				label: __( 'Remove headers' ),
				description: isRequest
					? __( 'Your site won’t receive them.' )
					: __( 'Visitors’ browsers won’t receive them.' ),
			};
		default:
			return { value, label: value };
	}
}

function HeaderSettings( { data, entry, errors, disabled, onChange }: SetupStepProps ) {
	const operations = getSchemaEnum< string >( entry, 'operation' ) ?? [ 'set', 'remove' ];
	const isRequest = data.ruleKey === 'managed.request_header';

	return (
		<Stack direction="column" gap="lg">
			<Stack direction="column" gap="xs">
				<RadioControl
					label={ __( 'What to do with the header' ) }
					hideLabelFromVision
					selected={ data.operation }
					options={ operations.map( ( value ) => getHeaderOperationOption( value, isRequest ) ) }
					disabled={ disabled }
					onChange={ ( operation ) => onChange( { operation } ) }
				/>
				<FieldError message={ errors.operation } />
			</Stack>
			{ data.operation === 'remove' ? (
				<ListField
					label={ __( 'Header names' ) }
					placeholder="X-Powered-By"
					help={ sprintf(
						/* translators: %d: the most headers a rule removes, e.g. 32 */
						__( 'Names such as X-Powered-By. Up to %d.' ),
						MAX_REMOVED_HEADERS
					) }
					value={ data.header }
					error={ errors.header }
					disabled={ disabled }
					getValueError={ ( name ) => getHeaderNameError( data.ruleKey, data.operation, name ) }
					onChange={ ( header ) => onChange( { header } ) }
				/>
			) : (
				<>
					<TextField
						label={ __( 'Header name' ) }
						placeholder={ isRequest ? 'X-Visitor-Country' : 'X-Robots-Tag' }
						help={
							isRequest
								? __( 'A name such as X-Visitor-Country.' )
								: __( 'A name such as X-Robots-Tag.' )
						}
						value={ data.header }
						error={ errors.header }
						disabled={ disabled }
						onChange={ ( header ) => onChange( { header } ) }
					/>
					<TextField
						label={ __( 'Header value' ) }
						placeholder={ isRequest ? '{{geo.country}}' : 'noindex' }
						help={
							isRequest
								? __(
										'Text, or one placeholder on its own that is filled in for each request, such as {{geo.country}}.'
									)
								: __( 'Text such as noindex.' )
						}
						value={ data.value }
						error={ errors.value }
						disabled={ disabled }
						onChange={ ( value ) => onChange( { value } ) }
					/>
				</>
			) }
			{ getHeaderRisks( data ).map( ( { headers, warning } ) => (
				<Notice
					key={ warning }
					variant="warning"
					title={ sprintf(
						/* translators: %s: one or more HTTP header names, e.g. "ETag, Cache-Control" */
						__( 'Be careful with %s' ),
						joinList( headers )
					) }
				>
					{ warning }
				</Notice>
			) ) }
		</Stack>
	);
}

function getIgnoreOption( value: string ) {
	switch ( value ) {
		case 'arg':
			return {
				value,
				label: __( 'The whole parameter' ),
				description: __( 'Pages with and without it share one cached copy.' ),
			};
		case 'value':
			return {
				value,
				label: __( 'Only its value' ),
				description: __(
					'Pages with the parameter share one copy. Pages without it keep their own.'
				),
			};
		default:
			return { value, label: value };
	}
}

function IgnoreArgsSettings( { data, entry, errors, disabled, onChange }: SetupStepProps ) {
	const ignoreOptions = getSchemaEnum< string >( entry, 'ignore' ) ?? [ 'arg', 'value' ];
	return (
		<Stack direction="column" gap="lg">
			<ListField
				label={ __( 'Query parameters' ) }
				placeholder="utm_source"
				help={ __(
					'Names such as utm_source, utm_campaign or gclid. Only ignore parameters your pages don’t use.'
				) }
				value={ data.args }
				error={ errors.args }
				disabled={ disabled }
				getValueError={ getQueryParameterError }
				onChange={ ( args ) => onChange( { args } ) }
			/>
			<Stack direction="column" gap="xs">
				<RadioControl
					label={ __( 'What to ignore' ) }
					selected={ data.ignore }
					options={ ignoreOptions.map( getIgnoreOption ) }
					disabled={ disabled }
					onChange={ ( ignore ) => onChange( { ignore } ) }
				/>
				<FieldError message={ errors.ignore } />
			</Stack>
		</Stack>
	);
}

function getAllowlistActionOption( value: string ) {
	switch ( value ) {
		case 'allow':
			return {
				value,
				label: __( 'Your block and challenge rules' ),
				description: __( 'For addresses you fully trust.' ),
			};
		case 'skip_challenge':
			return {
				value,
				label: __( 'Only your challenge rules' ),
				description: __( 'Your block rules still apply.' ),
			};
		default:
			return { value, label: value };
	}
}

function AllowlistSettings( {
	data,
	entry,
	visitorIp,
	errors,
	disabled,
	onChange,
}: SetupStepProps ) {
	const actions = getSchemaEnum< string >( entry, 'action' ) ?? [ 'allow', 'skip_challenge' ];
	const ips = splitList( data.ips );
	const canAddVisitorIp =
		!! visitorIp &&
		ips.length < MAX_ALLOWLIST_IPS &&
		! ips.some( ( range ) => isIpInRange( visitorIp, range ) );

	return (
		<Stack direction="column" gap="lg">
			<ListField
				label={ __( 'IP addresses' ) }
				placeholder="203.0.113.10"
				help={ sprintf(
					/* translators: %d: the most IP addresses a rule takes, e.g. 100 */
					__( 'Addresses or ranges, such as 203.0.113.10 or 198.51.100.0/24. Up to %d.' ),
					MAX_ALLOWLIST_IPS
				) }
				value={ data.ips }
				error={ errors.ips }
				disabled={ disabled }
				getValueError={ ( value ) => getListValueError( 'ip.src', 'in_cidr', value ) }
				onChange={ ( value ) => onChange( { ips: value } ) }
			/>
			{ visitorIp && (
				<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
					<Button
						variant="secondary"
						disabled={ disabled || ! canAddVisitorIp }
						onClick={ () => onChange( { ips: joinList( [ ...ips, visitorIp ] ) } ) }
						__next40pxDefaultSize
					>
						{ sprintf(
							/* translators: %s: the visitor's IP address */
							__( 'Add my IP address (%s)' ),
							visitorIp
						) }
					</Button>
				</Stack>
			) }
			<Stack direction="column" gap="xs">
				<RadioControl
					label={ __( 'What these addresses skip' ) }
					help={
						data.scope === 'site'
							? __(
									'Rules for one domain run first, so this rule doesn’t affect them. To skip those, add an allowlist rule for that domain.'
								)
							: undefined
					}
					selected={ data.action }
					options={ actions.map( getAllowlistActionOption ) }
					disabled={ disabled }
					onChange={ ( action ) => onChange( { action } ) }
				/>
				<FieldError message={ errors.action } />
			</Stack>
			<Notice title={ __( 'This doesn’t turn off WordPress.com’s protection' ) }>
				{ __(
					'WordPress.com’s own protection, such as defensive mode, can still challenge or block these addresses.'
				) }
			</Notice>
		</Stack>
	);
}

function getFenceActionOption( value: string ) {
	switch ( value ) {
		case 'block':
			return { value, label: __( 'Block' ), description: __( 'Refuse the request.' ) };
		case 'challenge':
			return {
				value,
				label: __( 'Challenge' ),
				description: __( 'Make the visitor pass a browser check first.' ),
			};
		default:
			return { value, label: value };
	}
}

function FenceSettings( { data, entry, errors, disabled, onChange }: SetupStepProps ) {
	const actions = getSchemaEnum< string >( entry, 'action' ) ?? [ 'block', 'challenge' ];
	return (
		<Stack direction="column" gap="xs">
			<RadioControl
				label={ __( 'What to do with matching requests' ) }
				hideLabelFromVision
				selected={ data.action }
				options={ actions.map( getFenceActionOption ) }
				disabled={ disabled }
				onChange={ ( action ) => onChange( { action } ) }
			/>
			<FieldError message={ errors.action ?? errors.status_code } />
		</Stack>
	);
}

function CrawlerSettings( { data, ruleKeyOptions = [], disabled, onChange }: SetupStepProps ) {
	return (
		<RadioControl
			label={ __( 'What to do with AI crawlers' ) }
			hideLabelFromVision
			selected={ data.ruleKey }
			options={ ruleKeyOptions.map( ( value ) => ( {
				...getFenceActionOption(
					value === 'managed.challenge_ai_crawlers' ? 'challenge' : 'block'
				),
				value,
			} ) ) }
			disabled={ disabled }
			onChange={ ( ruleKey ) => onChange( { ruleKey } ) }
		/>
	);
}

function ApplyTo( {
	data,
	entry,
	domains,
	isEditing,
	errors,
	disabled,
	onChange,
}: SetupStepProps ) {
	if ( isEditing || ! entry.scopes.includes( 'domain' ) ) {
		return (
			<Stack direction="column" gap="xs">
				<Text>
					{ data.scope === 'domain'
						? sprintf(
								/* translators: %s: domain name */
								__( 'This rule applies to %s.' ),
								data.domainName
							)
						: __( 'This rule applies to all of your site’s domains.' ) }
				</Text>
				<FieldError message={ errors.domain_name } />
			</Stack>
		);
	}

	return (
		<Stack direction="column" gap="lg">
			<RadioControl
				label={ __( 'Apply to' ) }
				hideLabelFromVision
				selected={ data.scope }
				options={ [
					{
						value: 'site',
						label: __( 'All domains' ),
						description: __( 'Every domain your site uses.' ),
					},
					{
						value: 'domain',
						label: __( 'One domain' ),
						description: __( 'Only the domain you choose.' ),
					},
				] }
				disabled={ disabled }
				onChange={ ( scope ) =>
					onChange( {
						scope: scope === 'domain' ? 'domain' : 'site',
						domainName: scope === 'domain' ? data.domainName || domains[ 0 ] || '' : '',
					} )
				}
			/>
			{ data.scope === 'domain' && (
				<>
					<Stack direction="column" gap="xs">
						<SelectControl
							label={ __( 'Domain' ) }
							value={ data.domainName }
							options={ [
								{ value: '', label: __( 'Choose a domain' ), disabled: true },
								...domains.map( ( domain ) => ( { value: domain, label: domain } ) ),
							] }
							disabled={ disabled }
							aria-invalid={ !! errors.domain_name }
							aria-describedby={ errors.domain_name ? 'edge-rule-domain-error' : undefined }
							onChange={ ( domainName ) => onChange( { domainName } ) }
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<FieldError id="edge-rule-domain-error" message={ errors.domain_name } />
					</Stack>
					<Notice variant="warning">
						{ __( 'If you remove this domain from your site, this rule is deleted with it.' ) }
					</Notice>
				</>
			) }
		</Stack>
	);
}

export default function SetupStep( props: SetupStepProps ) {
	const {
		data,
		entry,
		matchers,
		errors,
		disabled,
		isEdgeCacheOff,
		ruleKeyOptions,
		simpleForm,
		onChange,
		onOpenBuilder,
	} = props;
	const [ hasOpenedBuilder, setHasOpenedBuilder ] = useState( false );
	const minConditions = getMinConditions( data.ruleKey );
	const canSwitchRuleKey = !! ruleKeyOptions && ruleKeyOptions.length > 1;

	const addConditionsButton = (
		<Stack justify="flex-start">
			<Button
				variant="secondary"
				disabled={ disabled }
				onClick={ () => {
					setHasOpenedBuilder( true );
					onOpenBuilder();
				} }
				__next40pxDefaultSize
			>
				{ __( 'Add more conditions' ) }
			</Button>
		</Stack>
	);

	return (
		<Stack direction="column" gap="xl">
			{ entry.phase === 'cache' && isEdgeCacheOff && (
				<Notice variant="warning" title={ __( 'Edge cache is off' ) }>
					{ __(
						'Cache rules have no effect while edge cache is off. You can still add this rule; it starts working when you turn edge cache on.'
					) }
				</Notice>
			) }
			{ data.ruleKey === 'managed.redirect' && (
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ simpleForm ? getSimpleFormTitle( simpleForm ) : __( 'Where to send visitors' ) }
						level={ 3 }
					/>
					<RedirectSettings { ...props } />
					{ simpleForm && addConditionsButton }
				</Stack>
			) }
			{ data.ruleKey === 'managed.rewrite' && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'What to show instead' ) } level={ 3 } />
					<RewriteSettings { ...props } />
				</Stack>
			) }
			{ isHeaderRule( data.ruleKey ) && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'What to do' ) } level={ 3 } />
					<HeaderSettings { ...props } />
				</Stack>
			) }
			{ data.ruleKey === 'managed.cache_ignore_args' && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'Parameters to ignore' ) } level={ 3 } />
					<IgnoreArgsSettings { ...props } />
				</Stack>
			) }
			{ data.ruleKey === 'managed.ip_allowlist' && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'Addresses to trust' ) } level={ 3 } />
					<AllowlistSettings { ...props } />
				</Stack>
			) }
			{ data.ruleKey === 'managed.security_fence' && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ __( 'What to do' ) } level={ 3 } />
					<FenceSettings { ...props } />
				</Stack>
			) }
			{ canSwitchRuleKey && (
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'What to do' ) }
						description={ __( 'The list of known AI crawlers is kept up to date for you.' ) }
						level={ 3 }
					/>
					<CrawlerSettings { ...props } />
				</Stack>
			) }
			{ simpleForm && simpleForm !== 'redirect_old_url' && (
				<Stack direction="column" gap="lg">
					<SectionHeader title={ getSimpleFormTitle( simpleForm ) } level={ 3 } />
					<SimpleConditions
						form={ simpleForm }
						condition={ data.conditions[ 0 ] }
						errors={ errors }
						disabled={ disabled }
						onChange={ ( condition ) => onChange( { conditions: [ condition ] } ) }
					/>
					{ addConditionsButton }
				</Stack>
			) }
			{ takesConditions( data.ruleKey ) && ! simpleForm && (
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'When it applies' ) }
						description={
							minConditions === 0
								? __(
										'Optional. Add conditions to narrow the rule, for example to one path. Requests must match all of them.'
									)
								: __( 'The rule acts on requests that match all of these conditions.' )
						}
						level={ 3 }
					/>
					<ConditionBuilder
						conditions={ data.conditions }
						matchers={ matchers }
						errors={ errors }
						disabled={ disabled }
						minConditions={ minConditions }
						allowGroups={ takesConditionGroups( data.ruleKey ) }
						focusOnMount={ hasOpenedBuilder }
						onChange={ ( conditions ) => onChange( { conditions } ) }
					/>
				</Stack>
			) }
			{ ! takesConditions( data.ruleKey ) && ! canSwitchRuleKey && (
				<Text>
					{ __(
						'There’s nothing to set up. The list of known AI crawlers is kept up to date for you.'
					) }
				</Text>
			) }
			<Stack direction="column" gap="lg">
				<SectionHeader title={ __( 'Apply to' ) } level={ 3 } />
				<ApplyTo { ...props } />
			</Stack>
		</Stack>
	);
}
