Feature: Production offline app shell
	As a Reader
	I want the built app to keep opening when the server process is stopped
	So that I can keep reading and editing locally

	Scenario: Reload, unvisited deep link and new tab survive a server outage
		Given the production server is running with a fresh database
		When I open the production app
		And I add content 'before-outage' 'hola amigo'
		And I stop the production server
		When I reload
		Then 'before-outage' appears in the list
		When I visit '/es/words'
		Then the Words page is visible
		And I open a new tab at '/es/texts' while the server is stopped
		Then the new tab shows 'before-outage'
		When I add content 'during-outage' 'buenos dias'
		And I reload
		Then 'during-outage' appears in the list
		When I restart the production server
		Then the sync status is 'Synced'
