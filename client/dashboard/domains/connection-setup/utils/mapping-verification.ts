import {
	type DomainConnectionSetupModeValue,
	DomainConnectionSetupMode,
	DomainMappingStatus,
} from '@automattic/api-core';

export function isMappingVerificationSuccess(
	mode: DomainConnectionSetupModeValue | null,
	verificationStatus: DomainMappingStatus | undefined
) {
	if ( ! verificationStatus || ! mode ) {
		return false;
	}

	const {
		has_wpcom_nameservers: hasWpcomNameservers,
		has_wpcom_ip_addresses: hasWpcomIpAddresses,
		has_cloudflare_ip_addresses: hasCloudflareIpAddresses,
		resolves_to_wpcom: resolvesToWpcom,
	} = verificationStatus || {};

	if ( DomainConnectionSetupMode.SUGGESTED === mode && hasWpcomNameservers ) {
		return true;
	}

	if ( DomainConnectionSetupMode.ADVANCED === mode && hasWpcomIpAddresses ) {
		return true;
	}

	return !! ( hasCloudflareIpAddresses && resolvesToWpcom );
}
