Feature: Production server outage recovery
	As a Reader
	I want to keep reading and editing when the server process is stopped
	So that my local work reconciles automatically when it returns

	Scenario: Reading offline, recovering Dictionary translations and reconciling edits after a server restart
		Given the production server is running with a fresh database
		When I open the production app
		And I add content 'outage-book' 'hola amigo'
		When I click the link 'outage-book'
		And I hover over the word 'hola'
		Then the tooltip for 'hola' shows 'hello, hi (interj)'
		When I stop the production server
		Then the sync status is 'Offline (saved locally)'
		When I click the word 'hola'
		And I click the word 'amigo'
		And I click the word 'amigo'
		And I reload
		Then 'hola amigo' is visible
		When I hover over the word 'hola'
		Then the tooltip for 'hola' shows 'hello, hi (interj)'
		When I complete the text
		And I add content 'offline-edit' 'buenos dias'
		And I reload
		Then 'offline-edit' appears in the list
		And the 'outage-book' row shows a Completed badge dated today
		When I visit '/es/words'
		Then the Words page is visible
		And I open a new tab at '/es/texts' while the server is stopped
		Then the new tab shows 'offline-edit'
		When I switch Language to 'Italian'
		And I add content 'italian-offline' 'acqua'
		When I click the link 'italian-offline'
		And I hover over the word 'acqua'
		Then the tooltip for 'acqua' shows 'Translations unavailable'
		When I restart the production server
		Then the sync status is 'Synced'
		When I hover over the word 'acqua'
		Then the tooltip for 'acqua' shows 'water (n)'
		When I open a fresh browser as the same Reader
		Then the fresh browser shows 'offline-edit'
		And the fresh browser shows 'outage-book'
		And the fresh browser shows at least 1 known Words
		When I reload the fresh browser
		Then the sync status in the fresh browser is 'Synced'
		And the fresh browser shows 'offline-edit'
		And no application errors occurred
