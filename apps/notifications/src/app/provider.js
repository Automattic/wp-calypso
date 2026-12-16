let instance;

export const wpcom = () => instance;

export function setProvider( provider ) {
	instance = provider;
}
