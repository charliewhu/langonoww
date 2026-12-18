import { createContext } from 'svelte'
import type { Services } from '#lib/services'

const [getServicesContext, setServicesContext] = createContext<Services>()

export function setServices(services: Services) {
	setServicesContext(services)
}

export function getServices() {
	return getServicesContext()
}
