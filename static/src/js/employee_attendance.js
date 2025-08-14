odoo.define('hr_xploria.employee.attendance.process', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');

    //Attendance Tree View Action
    var hrms_employee_attendance_tree_view_action = AbstractAction.extend({
		init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
            this.search_start_date = false;
            this.search_end_date = false;
            this.date_keys = [];
        },
        
        events: {
			'change #employee_candidate_filter' : 'change_employee_attendance_filter',
			'change #employee_workmode' : 'change_employee_attendance_filter',
		},
		
        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'employee.profile',
                    'fields': ["id", "first_name"],
                    'filter': 'first_name',
                    'operator': 'ilike',
                    'elementId': '#employee_candidate_filter',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
            },{
				'model': 'employee.work.mode',
				'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#employee_workmode',
                'event': ['keyup'],
                'sorting_field': ["id"],
			}]
            $('.headerKeyAttributes').show();
	        $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeAttendanceTreeHeader', {'session': session}));
	        self.$el.append(QWeb.render('EmployeeAttendanceTreeView', {'session': session}));
	        
	        var range_start = false;
	            var range_end = false;
	            if(self.search_start_date != false){
				   range_start = new Date ((moment(self.search_start_date,'YYYY-MM-DD'.toUpperCase())).format('dd/mm/yyyy'.toUpperCase()));
	               range_end = new Date ((moment(self.search_end_date,'YYYY-MM-DD'.toUpperCase())).format('dd/mm/yyyy'.toUpperCase()));
	            }
	            self.$el.find('.filterDateRange').daterangepicker({
	                startDate: range_start,
	                endDate: range_end,
	                format: 'dd/mm/yyyy'.toUpperCase(),
	                ranges: {
	                    'Past One Week': [new Date(moment(new Date(moment().subtract(6,'days')),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY')),new Date(moment(new Date(),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY'))],
	                    'Past Two Weeks': [new Date(moment(new Date(moment().subtract(14,'days')),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY')), new Date(moment(new Date(),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY'))],
	                    'This Week': [new Date(moment(moment().startOf('week'),'dd/mm/yyyy'.toUpperCase())), new Date(moment(moment().endOf('week'),'dd/mm/yyyy'.toUpperCase()))],
	                    'This Month': [new Date(moment(moment().startOf('month'),'dd/mm/yyyy'.toUpperCase())), new Date(moment(moment().endOf('month'),'dd/mm/yyyy'.toUpperCase()))],
	                    'Past Month': [new Date(moment(moment().subtract(1, 'month').startOf('month'),'dd/mm/yyyy'.toUpperCase())), new Date(moment(moment().subtract(1, 'month').endOf('month'),'dd/mm/yyyy'.toUpperCase()))],
	                    'Reset': [new Date(moment(new Date(moment().subtract(1,'days')),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY')), new Date(moment(new Date(moment().subtract(1,'days')),'dd/mm/yyyy'.toUpperCase()).format('MM/DD/YYYY'))],
	                }
	            },function(start, end, label) {
					if(label != 'Reset'){
	                    $('.filterDateRange span.filterDateRangeSpan').html(start.format('D MMM YYYY') + ' - ' + end.format('D MMM YYYY'));
	                    self.search_start_date = start.format('D MMM YYYY'); //start.format('YYYY-MM-DD');
	                    self.search_end_date = end.format('D MMM YYYY'); //end.format('YYYY-MM-DD');
	                } else {
	                    $('.filterDateRange span.filterDateRangeSpan').html('This Week')
	                    self.search_start_date = (moment(moment().startOf('week'),'dd/mm/yyyy'.toUpperCase())).format('D MMM YYYY');
	                    self.search_end_date = (moment(moment().endOf('week'),'dd/mm/yyyy'.toUpperCase())).format('D MMM YYYY');	                    
	                }
	                self.change_employee_attendance_filter();
	           });
	           
	        //Default Filters
			var default_date_filter = JSON.stringify({
										'from_date': (moment(moment().startOf('week'),'dd/mm/yyyy'.toUpperCase())).format('YYYY-MM-DD'),
										'to_date': (moment(moment().endOf('week'),'dd/mm/yyyy'.toUpperCase())).format('YYYY-MM-DD'),
            						});										  
            self.search_data = {
                'order': 'ac.person_name',
                'start': 0,
                'length': -1,
                'search' : default_date_filter.replace("'", "''"),
            };
            self.global_search_data = self.search_data;
            self.render_employee_attendance_table();
        },
        
        render_employee_attendance_table: function(){
			var self = this;
			rpc.query({
                model: 'res.company.employee.attendance.details',
                method: 'get_employee_attendance_data',
                args: [self.global_search_data],
            }).then(function(result) {
				self.date_keys = result.date_headers;
				self.$el.find('#employee_attendance_table_div').empty().append(QWeb.render('employee_attendance_table_template', {'session': session,
	            														   'attendance_results': result.attendance_results.data,
	            														   'attendance_keys': self.date_keys}));
	            if(self.search_start_date != false){
					self.search_start_date = (moment(self.search_start_date,'YYYY-MM-DD'.toUpperCase())).format('D MMM YYYY');
	                self.search_end_date = (moment(self.search_end_date,'YYYY-MM-DD'.toUpperCase())).format('D MMM YYYY')
					self.$el.find('.filterDateRange span.filterDateRangeSpan').html(self.search_start_date + ' - ' + self.search_end_date);
	           } else {
	                self.search_start_date = (moment(moment().startOf('week'),'dd/mm/yyyy'.toUpperCase())).format('D MMM YYYY');
	                self.search_end_date = (moment(moment().endOf('week'),'dd/mm/yyyy'.toUpperCase())).format('D MMM YYYY');
	                //self.$el.find('.filterDateRange span.filterDateRangeSpan').html(self.search_start_date + ' - ' + self.search_end_date);
	                self.$el.find('.filterDateRange span.filterDateRangeSpan').html('This Week');
	           }
	           self.dpd_load();
            });
		},
        
		get_attendance_filter_data: function(){
            var self = this;
            var searchData = {};
            var filters = {};
            searchData.start = 0;
            searchData.length = -1;
            searchData.order = 'ac.person_name';
            filters['employee_id'] = self.$el.find('#employee_candidate_filter').val();
            filters['workmode_id'] = self.$el.find('#employee_workmode').val();
            self.search_start_date = moment(self.search_start_date, 'D MMM YYYY').format('YYYY-MM-DD'); 
            self.search_end_date = moment(self.search_end_date, 'D MMM YYYY').format('YYYY-MM-DD'); 
            filters['from_date'] = self.search_start_date;
            filters['to_date'] = self.search_end_date;
            searchData.search = JSON.stringify(filters);
            searchData.search = searchData.search.replace("'", "''");
            return searchData;
        },
        
        change_employee_attendance_filter(){
			var self = this;
            self.global_search_data = self.get_attendance_filter_data();
            self.render_employee_attendance_table();
		},
		
		export_employee_attendance_report: function(){
			var self = this;
			var filters = self.exportFilter;
			var baseURL = "/download_employee_attendance_data";
			if(filters['order'] != undefined){
				baseURL += `?order=`+filters['order'];
			}
			if(filters['start'] != undefined){
				baseURL += `&start=`+filters['start'];
			}
			if(filters['length'] != undefined){
				baseURL += `&length=`+filters['length'];
			}
            try{
				var searchFilters = filters['search'] != '' ? JSON.parse(filters['search']) : false;
				console.log('searchFilters =>',searchFilters);
				if(searchFilters['employee_id'] != undefined){
					baseURL += `&employee_id=`+searchFilters['employee_id'];
				}
				if(searchFilters['from_date'] != undefined){
					baseURL += `&from_date=`+searchFilters['from_date'];
				}
				if(searchFilters['to_date'] != undefined){
					baseURL += `&to_date=`+searchFilters['to_date'];
				}
				if(searchFilters['view_type'] != undefined){
					baseURL += `&view_type=`+searchFilters['view_type'];
				}
				if(searchFilters['global_search_value'] != undefined){
					baseURL += `&global_search_value=`+searchFilters['global_search_value'];
				}
			}catch(e){
				console.log('Error on searchFilter = ',e)
			}
			self.do_action({
                'type': 'ir.actions.act_url',
                'url': baseURL,
                'nodestroy': true,
                'target': 'self',
            });
		},
		
		destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
        
        dpd_load: function(data) {
            var self = this;
            var dpds = self.dpds;
            $.each(dpds, function(index) {
                var dpd = dpds[index];
                if ($(dpd.elementId).closest('.modal-content').length != 0)
                    var dropdownParent = $(dpd.elementId).closest('.modal-content');
                else
                    var dropdownParent = $(document.body)
                self.$(dpd.elementId).select9({
                    ajax: {
                        url: function(params) {
                            return '/FetchDropdownData';
                        },
                        quietMillis: 200,
                        data: function(params) {
                            var query = {
                                search: params.term, //search term
                                page: params.page - 1 || 0, // page number
                                fields: dpd.fields,
                                model: dpd.model,
                                filterFields: dpd.filter,
                                operator: dpd.operator,
                                sorting_field: dpd.sorting_field
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data)
                            total_count = ip_data.total_count
                            if (page == 1) {
                                var temp_list =[{id:'', text:'Select'}];
                                ip_data['results'] = temp_list.concat(ip_data['results'])
                            }
                            return {
                                results: ip_data.results,
                                pagination: {
                                    more: (page * 10) < total_count
                                }
                            };
                        }
                    },
                    dropdownParent: dropdownParent
                }).on('select9:opening', function(e) {
                    $(this).data('select9').$dropdown.find(':input.select9-search__field').attr('placeholder', 'Search...');
                });
            });
        },
	});
	
	// Add Extended Action to Core Registry
    core.action_registry.add('hrms.employees.attendance.tree.view', hrms_employee_attendance_tree_view_action);
});