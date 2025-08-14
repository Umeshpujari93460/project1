odoo.define('hr_xploria.employee_profile', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    var translation = require('web.translation');
    var _t = translation._t;
    var utils = require('web.utils');
    /*var ListModel = require('web.ListModel');
    var ListRenderer = require('web.ListRenderer');
    var ListController = require('web.ListController');
    var BasicView = require('web.BasicView');
    var DataExport = require('web.DataExport');*/
    
    
    //Candidate Profile Tree View Action
    var candidate_profile_tree_view_action = AbstractAction.extend({

        init: function(parent, options) {
            var self = this;

            self._super(parent, options);
            this.form_action_id = false;
            this.filter_dict = options.prev_search_from_form || {};
            console.log(this.filter_dict)
            this.quick_invite_country_code = '+91';
            this.default_status_filter = 'All';
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': 10
            };
        },

        events: {
            'click .check_all':'check_all',
            'click .actions_employee_profile_input': 'click_actions_employee_profile_input',
            'click .quick_invite_employee_form': 'click_quick_invite_employee',
            'focus .employee_invite_mobile_countrycode':'change_employee_invite_mobile_countrycode',
            'click .save_invite_profile': 'save_invite_profile',
            'click .admin_create_employee_form': 'click_admin_create_candidate_form',
            'click .employee_profile_tree_data': 'open_employee_profile_form_view',
            'click .admin_import_employee_form': 'click_admin_import_employee_form',
            'click .export_selected_employees_form': 'click_export_selected_employees_form',
            /*'click .export_all_employees_form': 'click_export_all_employees_form',
            'click .export_all_modal_employees_form': 'click_export_all_modal_employees_form',*/
            'click .deactivate_selected_employees_form': 'click_deactivate_selected_employees_form',
            'click .generate_id_selected_employees_form': 'click_generate_id_selected_employees_form',
            'click .generate_insurance_data_selected_employees_form': 'click_generate_insurance_data_selected_employees_form',
            'click .approve_selected_employees_form': 'click_approve_selected_employees_form',
            'change input[name=employee_status_group_filter]':'change_employee_status_group_filter',
            'change input[name=personal_credential_show]':'check_personal_credential_show',
            'click .admin_show_candidates_tree_view':'show_candidate_tree_view',
            'click .import_employee_insurance_form': 'click_import_employee_insurance_form',
            'click .bulk_update_employee_details_form': 'click_bulk_update_employee_details_form',
            
            'dragover #employeeInsuranceCardDataLabel': 'dragPreventDefault',
            'dragenter #employeeInsuranceCardDataLabel': 'dragPreventDefault',
            'drop #employeeInsuranceCardDataLabel': 'dragPreventDefault',
            'change .employeeInsuranceCardDataClass': 'change_employeeInsuranceCardDataClass',
            
            'click .import_uploaded_employee_insurance_card': 'click_import_uploaded_employee_insurance_card',
            /*'click .export_tds_modal_employees_form': 'click_export_tds_modal_employees_form',
            'click .export_tds_employees_form': 'click_export_tds_employees_form',
            'change #employee_export_fiscal_year_id': 'change_employee_export_fiscal_year_id',
            'change #employee_export_tds_fiscal_year_id': 'change_employee_export_tds_fiscal_year_id',*/
            
            'dragover #employeeInsuranceCardDataLabel': 'dragPreventDefaultBulkImport',
            'dragenter #employeeInsuranceCardDataLabel': 'dragPreventDefaultBulkImport',
            'drop #employeeInsuranceCardDataLabel': 'dragPreventDefaultBulkImport',
            'change .BulkUpdateEmployeeDataClass': 'change_BulkUpdateEmployeeDataClass',
            'click #modalBulkUpdateEmployee .delete_DocContent':'click_delete_employee_bulk_update_file',
            'click .download_bulk_updated_employee_details': 'download_employee_bulk_update_template',
            'click .import_bulk_updated_employee_details': 'click_import_bulk_updated_employee_details',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'employee.profile',
                    'fields': ["id", "first_name"],
                    'filter': 'first_name',
                    'operator': 'ilike',
                    'elementId': '#InviteProfileManager',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
                /*{
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#employee_export_fiscal_year_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_year',
                },
                {
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#employee_export_fiscal_period_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_period',
                },
                {
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#employee_export_tds_fiscal_year_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_year',
                },
                {
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#employee_export_tds_fiscal_period_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_period',
                },*/
            ];
            self.search_data['search'] = JSON.stringify({'status_filter':this.default_status_filter});
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_data',
                args: [self.search_data],
            }).then(function(result) {
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeProfileTreeHeader',{ 'session': session}));
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["","employee_internal_id", "employee_name","date_of_joining","relieving_date","work_location", "email", "phone_number", "alternate_mobile", "status", "is_active", "date_of_joining","relieving_date"];
                var main_search = "";
                self.$el.append(QWeb.render('EmployeeProfileTreeView', {
                    result: result.data, 'session': session
                }));
                self.dpd_load([]);
                var candidate_profile_table = self.$el.find("#employee_profile_tree_view_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : true,
                    "processing": true,
                    "serverSide": true,
                    order: [[ 1, "desc" ]],
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    "columnDefs": [{
                            'orderData': [11],
                            'targets': [3]
                        }, {
                            'targets': [11],
                            'visible': false,
                            'searchable': false
                        }, {
                            'targets': [10],
                            'orderable': false
                        }, {
                            'targets': [0],
                            'orderable': false
                        }, {
                            'orderData': [12],
                            'targets': [4]
                        }, {
                            'targets': [12],
                            'visible': false,
                            'searchable': false
                        }
                    ],
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },
                    
                    // Will show datatable info only if the record count is more than 10
                    "fnDrawCallback": function(oSettings) {
                        if (totalRecords <= 10) {$('.dataTables_paginate').hide();}
                        else{$('.dataTables_paginate').show();}
                        if(totalRecords == 0){$('.dataTables_info').hide();}
                        else{$('.dataTables_info').show();}
                    },
                    
                    "ajax": function(data, callback, settings) {
                        var searchData = {};
                        searchData.start = data.start;
                        searchData.length = data.length;
                        searchData.order = self.fields[data.order[0].column] + ' ' + data.order[0].dir;
                        var filter_dict = {};
                        var dtsr = '';
                        var selectedStatus = [];
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employee_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            $('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
                                filter_dict['company_id'] = self.$el.find("#company_select_id").val();
					        	var dtsr_arr = dtsr.split(',')
	                            if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter']))
	                            {
									dtsr='';
								}
					        }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            filter_dict['company_id'] = self.$el.find("#company_select_id").val();
                            $('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
					        }
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'employee.profile',
                            method: 'get_employee_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employee_profile_tree')) {
                            var renRow = QWeb.render('employee_profile_new_row', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                if(i!=0){
                                    $(this).attr('class', 'employee_profile_tree_data');
                                }
                               /* if (i == 8) {
                                    $(this).attr('id', data[6]);
                                }
                                if (i == 2) {
                                    $(this).attr('style',$(newRow[i]).attr("style")+'text-transform:capitalize;');
                                }
                                if( i == 3){
                                    $(this).attr('style',$(newRow[i]).attr("style")+'text-overflow: ellipsis;overflow: hidden;max-width:120px;white-space:nowrap');
                                }*/
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_tree');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    deferLoading: totalRecords
                });

                $("input[aria-controls=employee_profile_tree_view_table]").unbind();
                //self.$el.find('#employee_profile_tree_view_table').DataTable(self.dataTreeTableProp);
                $("input[aria-controls=employee_profile_tree_view_table]").bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = this.value;
                    candidate_profile_table.fnFilter(this.value);
                });
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                //Removed the existing search box comes with jquery datatable plugin
                self.$el.find('.dataTables_filter').hide();
                
                $('#employee_search_filter').bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = $('#employee_search_filter').val();
                    if(self.filter_dict != ''){
                        self.$el.find('.employee_ftr_search_btn').hide();
                        self.$el.find('.employee_ftr_clear_btn').show();
                    }
                    else{
                        self.$el.find('.employee_ftr_search_btn').show();
                        self.$el.find('.employee_ftr_clear_btn').hide();
                    }
                    self.filter_dict['from_date'] = self.search_start_date;
                    self.filter_dict['to_date'] = self.search_end_date;
                    var employee_profile_table = self.$el.find('#employee_profile_tree_view_table').DataTable();
                    employee_profile_table.search(self.filter_dict).draw();
                    setTimeout(function(){
                        var column = employee_profile_table.column(4);
                        column.visible(false);
                    }, 300);
                });
            });
         },
         
         check_personal_credential_show : function(event){
			var self = this;
			if($(event.currentTarget).prop('checked')){
				self.$el.find('.employeeEmailCrendentialsDiv').show();
			} else {
				self.$el.find('.employeeEmailCrendentialsDiv').hide();	
			}
		},
         
         change_employee_status_group_filter:function(event){
			var self = this;
			var filter_dict = {};
			var selectedStatus = [];
			
			if($(event.currentTarget).val()=='All'){
				$('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
				self.$el.find('#employee_ftr_all').prop('checked',true);
			} else if($(event.currentTarget).val()=='In Active'){
				$('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
				self.$el.find('#employee_ftr_inactive').prop('checked',true);
			} else{
				self.$el.find('#employee_ftr_all').prop('checked',false);
				self.$el.find('#employee_ftr_inactive').prop('checked',false);
			}
			
			$('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
				selectedStatus[index] = $(this).val();
	        });
	        filter_dict['status_filter']=selectedStatus;
            var employee_profile_table = self.$el.find('#employee_profile_tree_view_table').DataTable();
			    
		    if(selectedStatus.length > 0){
				employee_profile_table.search(filter_dict['status_filter']).draw();
			} else {
				self.$el.find('#employee_ftr_all').prop('checked',true);
				employee_profile_table.search([]).draw();
			}

            setTimeout(function(){
                if($(event.currentTarget).val()=='In Active'){
                    var column = employee_profile_table.column(4);
                    column.visible(true);
                } else {
                    var column = employee_profile_table.column(4);
                    column.visible(false);
                }
			}, 300);
		},
		
         click_actions_employee_profile_input: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                //$('.employee_actions_button_header').show();
                $('.employee_selected_action').show();
                //$('.employee_all_action').hide();
            }else{
                //$('.employee_actions_button_header').hide();
                $('.employee_selected_action').hide();
                //$('.employee_all_action').show();
            }
        },
         
         check_all: function(event){
            var self = this;
            var check=$('.check_all').prop('checked');
            $('.chk').prop('checked', check);
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                //$('.employee_actions_button_header').show();
                $('.employee_selected_action').show();
                //$('.employee_all_action').hide();
            }else{
                //$('.employee_actions_button_header').hide();
                $('employee_selected_action').hide();
                //$('.employee_all_action').show();
            }
        },
        
        get_selected_ids:function(){
                var self=this;          
                var selectedIds=[];
                $('.chk').each(function(element){
                    var element=$(this)[0];
                    if($(element).prop('checked')){
                        selectedIds.push(parseInt(element.id));
                    }
                });     
                return selectedIds;
            },
         
        click_quick_invite_employee: function() {
            var self = this;
            self.quick_invite_country_code = '+91';
            //self.$el.find('#modalInviteProfile .single_invite_body').empty().append(QWeb.render('EmployeeSingleInvite',{}));
            self.$el.find('#modalInviteProfile input:not(#is_employee_manager):not(#is_personal_credential_show):not(#fresher_check):not(#include_family_insurance_check)').attr('style','width:100% !important;');
            self.$el.find('#modalInviteProfile input.employee_invite_type').removeAttr('style');
            self.$el.find('#modalInviteProfile #InviteProfileEmail').removeClass('border-danger');
            self.$el.find('#employee_invite_single').prop('checked',true);
            self.$el.find(".InviteProfileFirstNameWarning").hide();
            self.$el.find(".InviteProfileEmailWarning").hide();
            self.$el.find(".InviteProfileLastNameWarning").hide();
            self.$el.find('#is_personal_credential_show').prop('checked',false);
            self.$el.find('#is_personal_credential_show').trigger('change');
            self.$el.find('#modalInviteProfile input').val('');
            self.$el.find('#modalInviteProfile').modal('show');
            
            //Invite Mobile Country Code Initiated
            self.$el.find('.employee_invite_mobile_countrycode_div').empty().append(`<input tabindex="-1" type="tel" class="form-control employee_invite_mobile_countrycode" autocomplete="password" id="employee_invite_mobile_country_code"/>`)
            self.$el.find('.employee_invite_mobile_countrycode').val('+91');
            if(self.$el.find('.employee_invite_mobile_countrycode').length != 0){
                var employee_invite_mobile_country_code_ip = document.querySelector(".employee_invite_mobile_countrycode");
                intlTelInput(employee_invite_mobile_country_code_ip, {
                    preferredCountries: ["in","us" ],
                });
            }
            self.change_employee_invite_mobile_countrycode();
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: "dd/mm/yyyy",
                    autoclose: true,
                    todayBtn: "linked",
                    //startDate: new Date(),
                });
            });
            
            self.dpds = [{
                'model': 'employee.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#employeeTypeId',
                'event': ['keyup'],
                'sorting_field': ["name"],
            }]
            self.dpd_load(self.data);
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
                            if('modal_type' in dpd){
                                if (dpd.elementId == '#employee_export_fiscal_period_id') {
                                    query['current_field_id'] = dpd.elementId;
                                    query['dependent_value'] = self.$('#employee_export_fiscal_year_id').val();
                                }
                                else if (dpd.elementId == '#employee_export_tds_fiscal_period_id') {
                                    query['current_field_id'] = dpd.elementId;
                                    query['dependent_value'] = self.$('#employee_export_tds_fiscal_year_id').val();
                                }
                                else{
                                    query['current_field_id'] = dpd.elementId;
                                }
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
        
        change_employee_invite_mobile_countrycode: function(event){
            var self = this;
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#InviteProfileMobile').val().replace(self.quick_invite_country_code,''));
            self.quick_invite_country_code = self.$el.find('#employee_invite_mobile_country_code').val();
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#InviteProfileMobile').val().trim());
            self.$el.find('#InviteProfileMobile').val(self.$el.find('#employee_invite_mobile_country_code').val()+' '+self.$el.find('#InviteProfileMobile').val());
            self.$el.find('#InviteProfileMobile').attr('mobile_pattern_code',self.quick_invite_country_code)
            var maxLength = parseInt(self.$el.find('#employee_invite_mobile_country_code').attr('placeholder').replaceAll(' ','').trim().length)+parseInt((self.quick_invite_country_code).length)+1
            self.$el.find('#InviteProfileMobile').attr('maxlength',maxLength)
        },
        
        save_invite_profile: function(event) {
            var self = this;
            var InviteModalEle = self.$el.find('#modalInviteProfile');
            var invite_profile_data = {};
            var validate_invite_profile = true;
            var email_regexp = new RegExp(/^([\w\.\-]+)@([\w\.\-]+)((\.(\w){2,6})+\s*?)$/);
            var name_regexp = new RegExp(/^[A-Za-z][A-Za-z\s]*$/) ///^[a-zA-Z\s][a-zA-Z0-9-.\s ]*$/);
            
            invite_profile_data['first_name'] = InviteModalEle.find('#InviteProfileFirstName').val().trim();
            invite_profile_data['last_name'] = InviteModalEle.find('#InviteProfileLastName').val().trim();
            invite_profile_data['email'] = InviteModalEle.find('#InviteProfileEmail').val().trim();
            invite_profile_data['mobile_country_code'] = InviteModalEle.find('.employee_invite_mobile_countrycode').val();
            invite_profile_data['mobile'] = InviteModalEle.find('#InviteProfileMobile').val().trim().replace(self.quick_invite_country_code,'').trim().replace(' ','');
            invite_profile_data['date_of_joining'] = InviteModalEle.find('#InviteProfileJoiningDate').val().trim();
            invite_profile_data['designation'] = InviteModalEle.find('#InviteProfileDesignation').val().trim();
            invite_profile_data['is_fresher'] = InviteModalEle.find('#fresher_check').prop('checked');
            invite_profile_data['is_family_insured'] = InviteModalEle.find('#include_family_insurance_check').prop('checked');

            if(InviteModalEle.find('.employeeEmailCrendentialsDiv').attr('style') == ''){
				invite_profile_data['personal_email'] = InviteModalEle.find('#InviteProfilePersonalEmail').val().trim();
				invite_profile_data['xploria_mail_password'] = InviteModalEle.find('#oneDotComPassword').val().trim();
				
				if(invite_profile_data['personal_email'] == ''){
	                validate_invite_profile = false;
	                InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','border-color:red !important;')
	            }
	            else{
	                if(!email_regexp.test(invite_profile_data['personal_email'])){
	                    validate_invite_profile = false;
	                    InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','border-color:red !important;')
	                    self.$el.find('.InviteProfilePersonalEmailWarning').show();
	                }
	                else{
	                    InviteModalEle.find('#InviteProfilePersonalEmail').attr('style','width:100% !important;')
	                    self.$el.find('.InviteProfilePersonalEmailWarning').hide();
	                }
	            }
	            if(invite_profile_data['xploria_mail_password'] == ''){
	                validate_invite_profile = false;
	                InviteModalEle.find('#oneDotComPassword').attr('style','border-color:red !important;')
	            }
	            else{
	                InviteModalEle.find('#oneDotComPassword').attr('style','width:100% !important;')
	            }
			}
			if (InviteModalEle.find('#employeeTypeId').val()){
                invite_profile_data['employee_type_id'] = parseInt(InviteModalEle.find('#employeeTypeId').val());
                InviteModalEle.find('div.quick_invite_employee_type_div > div > span > span.selection > span').attr('style','width:100% !important;');
            }
            else{
				InviteModalEle.find('div.quick_invite_employee_type_div > div > span > span.selection > span').attr('style','border-color:red !important;');
                validate_invite_profile = false;
			}
            if(invite_profile_data['first_name'] == '' || invite_profile_data['first_name'].length ==0 ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileFirstName').attr('style','border-color:red !important;')
            }
            else{
                if(!name_regexp.test(invite_profile_data['first_name'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileFirstName').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileFirstNameWarning').show();
                }
                else{
                   InviteModalEle.find('#InviteProfileFirstName').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfileFirstNameWarning').hide();
                }
            }
            if(invite_profile_data['email'] == ''){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileEmail').attr('style','border-color:red !important;')
            }
            else{
                if(!email_regexp.test(invite_profile_data['email'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileEmail').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileEmailWarning').show();
                }
                else{
                    InviteModalEle.find('#InviteProfileEmail').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfileEmailWarning').hide();
                }
            }
            if(invite_profile_data['date_of_joining'] == '' ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileJoiningDate').attr('style','border-color:red !important;')
            }
            else{
                InviteModalEle.find('#InviteProfileJoiningDate').attr('style','width:100% !important;')
            }
            
            if(invite_profile_data['last_name'] == '' || invite_profile_data['last_name'].length ==0 ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileLastName').attr('style','border-color:red !important;')
            }
            else{
                if(!name_regexp.test(invite_profile_data['last_name'])){
                    validate_invite_profile = false;
                    InviteModalEle.find('#InviteProfileLastName').attr('style','border-color:red !important;')
                    self.$el.find('.InviteProfileLastNameWarning').show();
                }
                else{
                   InviteModalEle.find('#InviteProfileLastName').attr('style','width:100% !important;')
                    self.$el.find('.InviteProfilelastNameWarning').hide();
                }
            }
            if(invite_profile_data['mobile'] == '' || invite_profile_data['mobile'].length < 8){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileMobile').attr('style','border-color:red !important;')
            }
            else{
                InviteModalEle.find('#InviteProfileMobile').attr('style','width:100% !important;')
            }
            if(invite_profile_data['designation'] == '' ){
                validate_invite_profile = false;
                InviteModalEle.find('#InviteProfileDesignation').attr('style','border-color:red !important;')
            }
            else{
                InviteModalEle.find('#InviteProfileDesignation').attr('style','width:100% !important;')
            }
            
            if(validate_invite_profile){
                //framework.blockUI();
                rpc.query({
                    model: 'employee.profile',
                    method: 'invite_employee_profile',
                    args: [invite_profile_data],
                }).then(function(result) {
                    //framework.unblockUI();
                    if (result['status'] == true) {
                        self.$el.find('#modalInviteProfile').modal('hide');
                        $.toast({
                            heading: 'Success',
                            text: 'Invited Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                        self.start();
                    } else {
                        $.toast({
                            heading: 'Warning',
                            text: result['comment'],
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                    }
                });
            }
        },
        
        click_admin_create_candidate_form: function() {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.temporary.candidate.profile.form.view',
                'target': 'current',
                'id': self.form_action_id,
                'create': true,
            });
            self.destroy();
        },
        
        show_candidate_tree_view: function(event){
			var self = this;
			self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.temporary.candidate.profile.tree.view',
                'target': 'current',
//                'id': self.form_action_id,
            });
            self.destroy();
		},
		
		click_import_employee_insurance_form: function(event){
           var self = this;
           self.$el.find("#modalImportInsuranceCard").modal("show");
            self.$el.find("#modalImportInsuranceCard .employeeInsuranceCardDataClass").val(''); 
            self.$el.find("#modalImportInsuranceCard .employeeInsuranceCardDataDocRowsUL").empty(); 
        },
        
        click_bulk_update_employee_details_form: function(event){
           var self = this;
           self.$el.find("#modalBulkUpdateEmployee").modal("show");
            self.$el.find("#modalBulkUpdateEmployee .BulkUpdateEmployeeDataClass").val(''); 
            self.$el.find("#modalBulkUpdateEmployee .BulkUpdateEmployeeDataDocRowsUL").empty(); 
        },
        
        dragPreventDefaultBulkImport: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
                self.change_BulkUpdateEmployeeDataClass(event, event.originalEvent.dataTransfer.files);
            }
        },
        
        click_import_bulk_updated_employee_details: function(event){
            var self = this;
            var data = {};
            var validation_flag = true;
            data['zipObj'] = self.$el.find('#modalBulkUpdateEmployee .BulkUpdateEmployeeDataDocRowsUL .DocContent_doc').attr('data');
            if(!data['zipObj']){
                $.toast({
                    text: 'Import File not found',
                    heading: "Warning",
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
                validation_flag = false;
            }
            if(validation_flag == true){
                rpc.query({
                model: 'employee.profile',
                method: 'import_bulk_employee_details',
                args: [data],
            }).then(function(result) {
                self.$el.find('#modalBulkUpdateEmployee').modal('hide');
                if(result== true){
					$.toast({
                            heading: 'Success',
                            text: 'Uploaded Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 5000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
				}
				else{
					$.toast({
                        text: 'Error while importing...',
                        heading: "Warning",
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
				}
            });
            }
         },
        
        download_employee_bulk_update_template : function(event){
			var self = this;
			session.get_file({url:'/download_employee_bulk_update_template'});
		},
        
        click_delete_employee_bulk_update_file: function(event){
			$(event.currentTarget).parents('.separateDocContent').remove();
			$('.employeeBulkUpdateEmployeeData_warning').removeClass("text-danger");
        },
        
        dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
                self.change_employeeInsuranceCardDataClass(event, event.originalEvent.dataTransfer.files);
            }
        },
        
        change_BulkUpdateEmployeeDataClass: function(event,ipfiles=[]){
            var self = this;
            $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.employeeBulkUpdateEmployeeData_warning').show();
            $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find(".employeeBulkUpdateEmployeeData_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
                $.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(xls|xlsx)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.employeeBulkUpdateEmployeeData_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                                $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.BulkUpdateEmployeeDataDocRows').show();
                                $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.employeeBulkUpdateEmployeeData_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = Math.floor(files[i].size/1000);
                                data['file'] =  upload.target.result.split(',')[1];
                                $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.BulkUpdateEmployeeDataDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.employeeBulkUpdateEmployeeData_warning').addClass("text-danger");
                    }
                });
            }
            else{
                $(event.currentTarget).parents('.employeeBulkUpdateCardDetailsDiv').find('.employeeInsuranceCardData_warning').addClass("text-danger");
            }
        },
        
        change_employeeInsuranceCardDataClass: function(event,ipfiles=[]){
            var self = this;
            $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardData_warning').show();
            $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find(".employeeInsuranceCardData_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
                $.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(zip|rar|7zip)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardData_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                                $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardDataDocRows').show();
                                $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardData_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = Math.floor(files[i].size/1000);
                                data['file'] =  upload.target.result.split(',')[1];
                                $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardDataDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardData_warning').addClass("text-danger");
                    }
                });
            }
            else{
                $(event.currentTarget).parents('.employeeInsuranceCardDetailsDiv').find('.employeeInsuranceCardData_warning').addClass("text-danger");
            }
        },
            
        click_import_uploaded_employee_insurance_card: function(event){
            var self = this;
            var data = {};
            var validation_flag = true;
            data['zipObj'] = self.$el.find('#modalImportInsuranceCard .employeeInsuranceCardDataDocRowsUL .DocContent_doc').attr('data');
            if(!data['zipObj']){
                $.toast({
                        text: 'Import File not found',
                        heading: "Warning",
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                validation_flag = false;
            }
            if(validation_flag == true){
                rpc.query({
	                model: 'employee.insurance.card.data',
	                method: 'import_employee_insurance_files',
	                args: [data],
	            }).then(function(result) {
	                self.$el.find('#modalViewDoc').modal('hide');
	                self.start();
	            });
            }
         },
        
        open_employee_profile_form_view: function(event) {
            var self = this;
            sessionStorage.setItem('employee_profile_id', JSON.stringify({
                "id": $(event.currentTarget).closest('tr').attr('id')
            }));
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.candidate.profile.form.view',
                'target': 'current',
                'form_id': $(event.currentTarget).closest('tr').attr('id'),
                'id': self.form_action_id,
            });
            self.destroy();
        },
        
        click_admin_import_employee_form: function() {
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'import',
                params: {
                    model: 'employee.profile',
                    //context: this.model.config.context,
                }
            },{'on_close':function(e){
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeProfileTreeHeader',{ 'session': session}));
            }});
            self.destroy();
        },
        
        /*click_export_tds_employees_form: function(event){
            var self = this;
            self.$el.find("#modalExportSalaryDetails").modal('hide');
            var fiscalyearid = self.$el.find('#employee_export_tds_fiscal_year_id').val();
            var fiscalperiodid = self.$el.find('#employee_export_tds_fiscal_period_id').val();
            var ids = [];
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_employee_tds_file?id='+ids+'&fiscalyearid='+fiscalyearid+'&fiscalperiodid='+fiscalperiodid, 
                'nodestroy': true, 
                'target': 'current',
                'employee_ids': ids,
            });
        },
        
        change_employee_export_fiscal_year_id: function(event){
            var self = this;
            self.$el.find("#employee_export_fiscal_period_id").val(null).trigger('change');
        },
        
        change_employee_export_tds_fiscal_year_id: function(event){
            var self = this;
            self.$el.find("#employee_export_tds_fiscal_period_id").val(null).trigger('change');
        },
        
        click_export_all_employees_form: function(event){
            var self = this;
            self.$el.find("#modalExportSalaryDetails").modal('hide');
            var fiscalyearid = self.$el.find('#employee_export_fiscal_year_id').val();
            var fiscalperiodid = self.$el.find('#employee_export_fiscal_period_id').val();
            var ids = [];
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/export_employee_data?id='+ids+'&fiscalyearid='+fiscalyearid+'&fiscalperiodid='+fiscalperiodid, 
                'nodestroy': true, 
                'target': 'current',
                'employee_ids': ids,
            });
        },
        
        click_export_all_modal_employees_form: function(event){
            var self = this;
            self.$el.find("#employee_export_fiscal_year_id").val(null).trigger('change');
            self.$el.find("#employee_export_fiscal_period_id").val(null).trigger('change');
            self.$el.find("#modalExportSalaryDetails").modal('show');
        },
        
        click_export_tds_modal_employees_form: function(event){
            var self = this;
            self.$el.find("#employee_export_tds_fiscal_year_id").val(null).trigger('change');
            self.$el.find("#employee_export_tds_fiscal_period_id").val(null).trigger('change');
            self.$el.find("#modalExportTDSDetails").modal('show');
        },*/
        
        click_export_selected_employees_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/export_employee_data?id='+ids, 
                'nodestroy': true, 
                'target': 'current',
                'employee_ids': ids,
            });
        },
        
        click_deactivate_selected_employees_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.profile',
                method: 'deactivate_employee_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },

        click_generate_insurance_data_selected_employees_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.profile',
                method: 'generate_employee_insurance_data',
                args: [ids],
            }).then(function(result) {
                var data_file = result['filecontent'];
                session.get_file({url:'/download_employee_insurance_data', data: {'id': data_file}});
            });
        },

        click_generate_id_selected_employees_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.profile',
                method: 'generate_id_employee_data',
                args: [ids],
            }).then(function(result) {
                var data_file = result['filecontent'];
                self.$el.find('#modalViewDoc').modal('show');
                self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
            });
        },
        
        click_approve_selected_employees_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.profile',
                method: 'approve_employee_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },
        
         oldclick_admin_import_employee_form: function() {
            var self = this;
            self.do_action({
                'type': 'ir.actions.client',
                'tag': 'hr.xploria.invite.bulk.employee.details',
                'target': 'new',
                'name':' Employee Import'
            }).then(function(){
                /*$(".o_technical_modal.show").addClass("identity_modal");  
                $(".identity_modal").find(".o_action").removeClass("o_action");
                $(".identity_modal").find(".modal-lg").removeClass("modal-lg");*/
                $(".o_technical_modal.show").find(".o_action").attr("style","overflow-x: hidden !important;")
              });
        },
         
        destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
         
     });
     
     //Candidate Profile Form View
    var candidate_profile_form_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            self.country_code = '+91';
            self.alt_country_code = '+91';
            self.image = false;
            self.imageChanged = false;
            self.valid_ifsc = true;
            self.no_duplicate_relationship = ['Father','Mother','Spouse','Guardian'];
            self.imagename = false;
            self.education_details_data = [];
            self.employment_details_data = [];
            self.validation_from = false;
            self.employee_profile_status = false;
            self.payslip_details = [];
            self.show_employee_view = false;
            self.goToTab = options.goToTab || false;
            self.is_resume_uploaded = false;
            self.isFromScreen = options.fromScreen || false;
            if (options && options['context'] && options['context']['is_employee'])
                self.is_employee = true;
            else
                self.is_employee = false;
            self.EmployeeProfileId = options.form_id || false;
            self.create = options.create || false;
            if (self.create == false && self.is_employee == false) {
                if (sessionStorage.getItem('employee_profile_id') === null) {
                    this.do_action({
                        type: 'ir.actions.client', 
                        tag: 'hr.xploria.candidate.profile.tree.view',
                        target: 'current',
                    });
                } else {
                    var employee_profile_session = JSON.parse(sessionStorage.getItem('employee_profile_id'));
                    self.EmployeeProfileId = employee_profile_session['id'];
                }
            }
        },

        events: {
            'click .menu-left-steps': 'toggle_menu',
            'click .close_side_pane': 'action_mouse_up',
            
            'click #candidate_form_back': 'candidate_form_back',
            'click .aside-div .nav-item a': 'click_aside_nav',
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'change #employee_date_of_birth': 'employee_date_of_birth_change',
            'click .addEducationDetails': 'add_education_details',
            'click .previousEmployeeTab': 'click_previousEmployeeTab',
            'click .nextEmployeeTab': 'save_employee_profile_form',
            'change .employee_img': 'change_employee_img',
            'blur #employee_permanent_address_zipcode': 'employee_permanent_address_zipcode_change',
            'change #employee_profile_ifsc_code': 'change_employee_profile_ifsc_code',
            'click #addressflexSwitchCheckChecked': 'addressFlexChanged',
            'click #isactiveflexSwitchCheckChecked': 'click_isactiveflexSwitchCheckChecked',
            'click #is_family_insuredflexSwitchCheckChecked': 'click_is_family_insuredflexSwitchCheckChecked',
            'keyup .permanent_address': 'change_permanent_address',
            'click .add_new_family_member': 'add_employee_family_member',
            'click .edit_employee_family_members': 'edit_employee_family_members',
            'click .delete_employee_family_member': 'delete_employee_family_member',
            'click .save_editable_employee_family_member': 'save_editable_employee_family_member',
            'change #employee_family_member_relationship' : 'change_employee_family_member_relationship',
            
            'click .nav_resume_tab' : 'render_resume_tab_details',
            'click .education_details_timeline_block' : 'edit_education_details',
            'click .delete_employee_education_detail' : 'delete_employee_education_detail',
            
            'click .addEmploymentDetails ': 'add_employment_details',
            'click .employment_details_timeline_block' : 'edit_employment_details',
            'click .delete_employee_employment_detail' : 'delete_employee_employment_detail',
            
            'dragover #employee_SignedOfferLetterLabel': 'dragPreventDefault',
            'dragenter #employee_SignedOfferLetterLabel': 'dragPreventDefault',
            'drop #employee_SignedOfferLetterLabel': 'dragPreventDefault',
            'change .employee_SignedOfferLetterClass': 'changeEmployeeSignedOfferLetterLabel',
            
            'dragover #employee_InsuranceCardLabel': 'dragPreventDefaultInsurance',
            'dragenter #employee_InsuranceCardLabel': 'dragPreventDefaultInsurance',
            'drop #employee_InsuranceCardLabel': 'dragPreventDefaultInsurance',
            'change .employee_InsuranceCardClass': 'changeEmployeeInsuranceCardLabel',
            
            'click .action_save_employee_profile_form': 'save_employee_profile_form',
            
            'click .personal_document_upload': 'click_personal_document_upload',
            'click .edit_identity_doc': 'click_personal_document_upload',
            'click .delete_identity_doc': 'click_deleteIdentityDocument',
            
            'click .view_identity_doc': 'click_viewIdentityDocument',
            'click .view_separateViewDocs': 'click_view_employee_resume_tab_file',
            'click .delete_DocContent':'click_delete_employment_file',
            'click .view_employee_education_file' : 'click_view_employee_resume_tab_file',
            'click .view_employee_employment_file' : 'click_view_employee_resume_tab_file',
            'click .view_employment_payslip':'click_view_employment_payslip',
            
            'change #employee_family_member_date_of_birth' : 'change_employee_family_member_age',
            
            'click .validatePayslipPassword': 'click_validatePayslipPassword',
            'click .validateAppraisalPassword': 'click_validateAppraisalPassword',
            'click .downloadEmployeePaySlip': 'click_downloadEmployeePaySlip',
            'click .downloadEmployeeIncrementLetter': 'click_downloadEmployeeIncrementLetter',
            'keyup #payslipPassword': 'keyup_payslipPassword',
            'keyup #appraisalPassword': 'keyup_appraisalPassword',

            'click .validateForm16Password': 'click_validateForm16Password',
            'click .refreshForm16Password': 'click_refreshForm16Password',
            'click .downloadEmployeeForm16': 'click_downloadEmployeeForm16',
            'keyup #form16Password': 'keyup_form16Password',
            
            'click .action_submit_employee_profile_form' : 'save_employee_profile_form',
            'click .action_approve_employee_profile_form' : 'approve_employee_profile_form',
            
            'click .update_checklist_document': 'click_update_checklist_document',
            'click .regenerate_relieving_document': 'click_regenerate_relieving_document',
            'click .initiate_exit_proces': 'click_initiate_exit_proces',
            'click .terminate_employee': 'click_terminate_employee',
            'click .view_resignation_document': 'click_view_resignation_document',
            'click .send_resignation_email': 'click_send_resignation_email',
            'click .save_exit_process_data': 'click_save_exit_process_data',
            'click .save_emp_termination_process_data': 'click_save_emp_termination_process_data',
            
            'click .audit_trail_nav': 'click_employee_audit_trail_tab_content',
            'click #employee_activities_audit_trail': 'render_employee_audit_details',
            'click #employee_email_audit_trail': 'render_email_audit_details',
            'click #view_email_audit_subject': 'click_view_email_audit_subject',
            'click .view_employee_email_attach_doc':'click_view_employee_email_attach_document',
            
            'click .validateSalaryStructurePassword' : 'validate_salary_structure_password',
            'click .refreshSalaryStructurePassword' : 'refresh_salary_structure_password',
            'keyup #salaryStructurePassword': 'keyup_salaryStructurePassword',
            //'click .addSalaryStructureDetailsBlock' : 'add_salary_structure_details_bock',
            'click .add_salary_structure_detail_row' : 'add_salary_structure_detail_row',
            'click .delete_employee_salary_structure' : 'delete_employee_salary_structure',
            'click .save_editable_employee_salary_structure' : 'save_editable_employee_salary_structure',
            'click .edit_employee_salary_structure' : 'edit_employee_salary_structure',
            'click .save_salary_structure': 'save_salary_structure',
            'change #show_employee_view':'show_salary_structure_employee_view',
            'change .salaryComponents' : 'change_employee_salary_payslip_component',
            
            'click .add_supporting_documents_row' : 'add_supporting_documents_row',
            'click .delete_employee_supporting_document' : 'delete_supporting_documents_row',
            'change .documentType' : 'change_employee_supporting_document_type',
            'dragover #employee_supporting_documents_label': 'dragPreventDefault',
            'dragenter #employee_supporting_documents_label': 'dragPreventDefault',
            'drop #employee_supporting_documents_label': 'dragPreventDefault',
            'change .employee_supporting_documentsClass': 'change_employee_supporting_document',
            'click .save_editable_employee_supporting_document' : 'save_editable_employee_supporting_document',
            'click .edit_employee_supporting_document' : 'edit_employee_supporting_document',
            'click .save_supporting_documents': 'save_supporting_documents',
            'click .download_employee_supporting_document' : 'click_download_supporting_document',
            
            'click .send_termination_email' : 'click_send_termination_email',

            'click .add_reimbursement_documents_row': 'click_add_reimbursement_documents_row',
            'click .edit_reimburse_row': 'click_edit_reimburse_row',
        },

        start: function() {
            var self = this;
            self.dpds = [{
                    'model': 'res.country.state',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_current_address_state_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'res.country',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_current_address_country_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'res.country.state',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_permanent_address_state_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'res.country',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_permanent_address_country_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'employee.profile',
                    'fields': ["id", "first_name"],
                    'filter': 'first_name',
                    'operator': 'ilike',
                    'elementId': '#employeeManagerId',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                }, {
                    'model': 'res.country.state',
                    'fields': ["name", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_profile_bank_state',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                }, {
                    'model': 'res.country',
                    'fields': ["name", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_profile_bank_country',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                }, {
                    'model': 'employee.type',
                    'fields': ["id", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employeeTypeId',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                }, {
                    'model': 'office.location',
                    'fields': ["name", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#employee_work_location',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                },
            ];
            self.$el.empty();
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_details',
                args: [{
                    'employee_profile_id': parseInt(self.EmployeeProfileId),
                    'is_employee': self.is_employee,
                }],
                }).then(function(result) {
                    var employee_profile_data = result['employee_profile_obj'];
                    self.data = employee_profile_data;
                    self.EmployeeProfileId = employee_profile_data['id'];
                    self.is_resume_uploaded = result['is_resume_uploaded'];
                    if(self.EmployeeProfileId){
							$('.important_contact_li').hide();
                    		$('.headerKeyAttributes').show();
                        $('.headerKeyAttributes').empty().append(QWeb.render('CandidateProfileHeaderView', {
                            data: employee_profile_data, session: session
                        }));
                    }
                    self.$el.append(QWeb.render('EmployeeProfileFormView', {
                        data: employee_profile_data, session: session,
                        'employee_family_members': result['employee_family_members'],
                    }));
                    self.render_supporting_documents();
                    self.renderResignationDataButtons();
                    self.render_reimbursement_details();
                    if(self.goToTab){
                        self.$el.find('li.' + self.goToTab + ' a').click();
                    }
                    self.$el.find(".date-picker").each(function() {
                        $(this).datepicker({
                            format: 'dd/mm/yyyy',
                            autoclose: true,
                            todayBtn: "linked",
                            maxViewMode: 'years',
                            endDate : new Date(),
                        });
                    });
                    self.$el.find(".exit-date-picker").each(function() {
                        $(this).datepicker({
                            format: 'dd/mm/yyyy',
                            autoclose: true,
                            todayBtn: "linked",
                            maxViewMode: 'years',
                        });
                    });
                    self.education_details_data = result['employee_education_details'];
                    self.employment_details_data = result['employee_employment_details'];
                    self.identity_details_data = result['employee_identity_data']
                    self.render_identity_details(self.identity_details_data);
                    if(self.data.is_active == true){
                        self.$el.find('#isactiveflexSwitchCheckChecked').prop('checked',true)
                    }
                    if(self.data.is_family_insured == true){
                        self.$el.find('#is_family_insuredflexSwitchCheckChecked').prop('checked',true)
                    }
                    /////////
                    ajax.jsonRpc('/web/dataset/call', 'call', {
                        model: 'employee.profile', 
                         method: 'get_employee_image', 
                         args:[self.EmployeeProfileId],
                    }).then(function (result) {
						self.$el.find('#nonemptyImageDataLabel').text('No file chosen');
						if(result){
							self.image = result.image;
	                        self.imagename = result.image_name;
	                        if (self.image) {
	                            self.$el.find('#nonemptyImageDataLabel').text(self.imagename);
	                            self.$el.find('.img-pp').removeAttr('src');
	                            self.$el.find('.img-pp').attr('src', "data:image/png;base64," + self.image);
	                        }
						}
                    }).guardedCatch(function(error, event) {
                        console.log("Error: ", error);
                    });
                    
                    ajax.jsonRpc('/web/dataset/call', 'call', {
                        model: 'asset.equipments', 
                         method: 'get_employee_asset_details', 
                         args:[self.EmployeeProfileId],
                    }).then(function (result) {
                        if(result){
                            self.$el.find('#employee_asset_audit_div').empty().append(QWeb.render('EmployeeAssetOwnedAudits',{ 'session': session, 'data': result}));
                        }
                    }).guardedCatch(function(error, event) {
                        console.log("Error: ", error)
                    });
                    
                    ajax.jsonRpc('/web/dataset/call', 'call', {
                        model: 'employee.insurance.card.data', 
                         method: 'get_employee_insurance_details', 
                         args:[self.EmployeeProfileId],
                    }).then(function (result) {
                        var data = {};
                        if(result && result.length != 0){
                            self.$el.find('.insurance_card_details_div').find('.employee_InsuranceCardDocRows').show();
                            self.$el.find('.insurance_card_details_div').find('.employee_InsuranceCard_warning').removeClass("text-danger");
                            data['file_name'] = result['filename'];
                            data['id'] = result['id'];
                            if(result['filename'])
                                data['file_type'] = result['filename'].trim().split('.').at(-1).trim();
                            data['file_size'] = result['file_size'];
                            data['is_converted'] = true;
                            //data['file'] =  result['filename'];
                            data['model'] = 'employee.insurance.card.data';
                            self.$el.find('.insurance_card_details_div').find('.employee_InsuranceCardDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true ? session.is_admin : false}))
                        }
                    }).guardedCatch(function(error, event) {
                        console.log("Error: ", error)
                    });
                    
                    if (self.imageChanged == true) {
                        var $avatar = $('.oe_topbar_avatar');
                        var avatar_src = session.url('/web/image', {
                            model: 'res.users',
                            field: 'image_128',
                            id: session.uid,
                        });
                        $avatar.attr('src', "base:image/png;base64," + avatar_src);
                        self.imageChanged = false;
                    }
                    /////////
                    self.country_code = employee_profile_data['mobile_country_code'];
                    self.alt_country_code = employee_profile_data['alternate_mobile_country_code'];
                    if(self.country_code == ''){
                        self.country_code = '+91';
                    }
                    if(self.alt_country_code == ''){
                        self.alt_country_code = '+91';
                    }
                    self.$el.find('#employee_mobile').val(self.country_code+' '+self.$el.find('#employee_mobile').val() != 'undefined' ? self.$el.find('#employee_mobile').val() : '' );
                    self.$el.find('#employee_mobile').attr('mobile_pattern_code',self.country_code)
                    self.$el.find('#employee_alternate_mobile').val(self.alt_country_code+' '+self.$el.find('#employee_alternate_mobile').val() != 'undefined' ? self.$el.find('#employee_alternate_mobile').val() : '' );
                    self.$el.find('#employee_alternate_mobile').attr('mobile_pattern_code',self.alt_country_code)
                    
                    self.$el.find('.employee_mobile_country_code').val(self.country_code);
                    self.$el.find('.employee_alt_mobile_country_code').val(self.alt_country_code);
                    //Initiating Mobile and Alternate Mobile Country Code
                    if(self.$el.find('.employee_mobile_country_code').length != 0){
                        var employee_mobile_country_code_ip = document.querySelector(".employee_mobile_country_code");
                        intlTelInput(employee_mobile_country_code_ip, {
                            preferredCountries: ["in","us" ],
                        });
                    }
                    if(self.$el.find('.employee_alt_mobile_country_code').length != 0){
                        var employee_alt_mobile_country_code_ip = document.querySelector(".employee_alt_mobile_country_code");
                        intlTelInput(employee_alt_mobile_country_code_ip, {
                            preferredCountries: ["in","us" ],
                        });
                    }
                    //Indian Pattern Initiated
                    var employee_mobile_ids = ['#employee_mobile','#employee_alternate_mobile'];
                    for(var index=0;index < employee_mobile_ids.length;index++){
                        if($(employee_mobile_ids[index]).attr('follow_pattern_code')){
                            var string_1 = $(employee_mobile_ids[index]).val().replace($(employee_mobile_ids[index]).attr('mobile_pattern_code'),'').trim().slice(0,5);
                            var string_2 = $(employee_mobile_ids[index]).val().replace($(employee_mobile_ids[index]).attr('mobile_pattern_code'),'').trim().slice(5);
                            $(employee_mobile_ids[index]).val($(employee_mobile_ids[index]).attr('mobile_pattern_code')+' ')
                            if(string_1 != '' && string_2 != ''){
                                $(employee_mobile_ids[index]).val($(employee_mobile_ids[index]).val()+string_1+' '+string_2)
                                if(index==0){
                                    $('.header_card_employee_mobile_number').text($(employee_mobile_ids[index]).val())
                                    $('.summary_employee_mobile_number').text($(employee_mobile_ids[index]).val())
                                }
                                if(index==1){
                                    $('.header_card_employee_alt_mobile_number').text($(employee_mobile_ids[index]).val())
                                    $('.summary_employee_alt_mobile_number').text($(employee_mobile_ids[index]).val())
                                }
                            }
                        }
                    }
                    var autocompleteOptions = {
                    autoFocus: true,
                    source: function(request, response) {
                        rpc.query({
                            model: 'res.nationality',
                            method: 'search_nationality_terms',
                            args: [request.term],
                        }).then(function(result) {
                            if(result){
                                if(result.length > 0){
                                    self.$el.find('#employee_profile_label_nationality_id').text('Nationality');
                                    self.$el.find('#employee_profile_label_nationality_id').css('color','');
                                    response(result);
                                } else {
                                    self.$el.find('#employee_profile_label_nationality_id').text('Invalid Nationality');
                                    self.$el.find('#employee_profile_label_nationality_id').css('color','red');
                                    self.$el.find("#employee_nationality").val(''); // removing previous id stored text
                                    response(result);
                                }
                            }
                            
                        });
                    },
                    select: function(event, ui) {
                        $("#employee_nationality").val(ui.item.value); // display the selected text
                        $("#employee_nationality_value").val(ui.item.label); // save selected id to hidden input
                        return false;
                    },
                    focus: function(event, ui) {
                        if(event.keyCode == 40 || event.keyCode == 38){ //Allowing only for up and down arrow keys
                            $("#employee_nationality").val(ui.item.value); // display the selected text
                            $("#employee_nationality_value").val(ui.item.label); // save selected id to hidden input
                        }   
                        return false; 
                    },
                };
                self.$el.find('#employee_nationality_value').autocomplete(autocompleteOptions);
                self.$el.find('#employee_gender').val(employee_profile_data['gender'] || '');
                self.$el.find('#employee_marital_status').val(employee_profile_data['marital_status'] || '');
                self.$el.find('#employee_blood_group').val(employee_profile_data['blood_group'] || '');
                self.marital_status = self.$el.find('#employee_marital_status').val();
                if(employee_profile_data['signed_offer_letter']){
					var res = {};
					res['id'] = self.EmployeeProfileId;
					res['file_type'] = employee_profile_data['signed_offer_letter_name'].trim().split('.').at(-1).trim();
					res['file_size'] = Math.floor(employee_profile_data['signed_offer_letter_size']/1000);
					res['file_name'] = employee_profile_data['signed_offer_letter_name'];
					self.$el.find('.employmentSignedOfferLetterDocRows').show();
					self.$el.find('.signed_offer_letter_details_div').find('.employmentSignedOfferLetterDocRowsUL').append(QWeb.render('separateViewDocs', {'res':res,'isDelVis':true}));
				}
                self.dpd_load(self.data);
                self.employee_profile_status = employee_profile_data['status'];
                if (session.is_admin == false) {
	                if (self.employee_profile_status != 'Initiated') {
						self.$el.find('.inner-content .right-content input:not(#payslipPassword):not(#appraisalPassword):not(#form16Password):not(#salaryStructurePassword)').attr("disabled", true);
						self.$el.find('.inner-content .right-content select').attr("disabled", true);
	                    self.$el.find('.edit_employee_family_members').remove();
	                    self.$el.find('.delete_employee_family_member').remove();
	                    self.$el.find('.add_new_family_member').remove();
	                    self.$el.find('.employmentSignedOfferLetterDocRows').find('.delete_DocContent_ul').remove();
	                   	$('div.identity_card_block').find('.sec-doc-actions').remove();
						$('div.identity_card_block').find('.list-card-actions').remove();
						self.$el.find('.action_save_employee_profile_form').remove();
						self.$el.find('.action_submit_employee_profile_form').remove();
	                }
				}
              })
          },
          
          candidate_form_back : function(event){
			var self = this;
			if(self.isFromScreen != false){
				self.do_action({
	                type: 'ir.actions.client', 
	                tag: self.isFromScreen,
	                target: 'current',
	            });
	            self.destroy();
			}
			else{
				self.do_action({
	                type: 'ir.actions.client', 
	                tag: 'hr.xploria.candidate.profile.tree.view',
	                target: 'current',
	            });
	            self.destroy();
            }
		  },
          
          click_initiate_exit_proces: function(event){
            var self = this;
            self.$el.find("#modalExitProcess").modal("show");
            self.$el.find("#modalExitProcess .date-picker").val('');
        },

        click_regenerate_relieving_document: function(event){
            var self = this;
            swal({
              title: "Are You Sure ?",
              text: "Already generated Relieving Letter will be discarded.",
              type: "warning",
              showCancelButton: true,
              confirmButtonText: "Yes, Proceed!",
              confirmButtonColor: "var(--color-primary-dft)",
              closeOnConfirm: true,
            },
            function(isconfirm){
                if(isconfirm){
                    rpc.query({
                        model: 'employee.profile',
                        method: 'generate_resignation_letter',
                        args: [parseInt(self.EmployeeProfileId)],
                    }).then(function(result) {
                        self.renderResignationDataButtons();
                    });
                }
            });
        },

        click_update_checklist_document: function(event){
            var self = this;
            var currentEle = $(event.currentTarget);
            rpc.query({
                model: 'employee.exit.data',
                method: 'update_checklist_status',
                args: [parseInt(currentEle.attr('data_id'))],
            }).then(function(result) {
                self.renderResignationDataButtons();
                $.toast({
                    heading: 'Success',
                    text: 'Successfully Updated',
                    showHideTransition: 'slide',
                    icon: 'success',
                    position: 'top-right',
                    loader: true,
                    hideAfter : 5000,
                    stack : 1,
                    loaderBg: '#FFB91D'
                });
            });
        },

        click_terminate_employee: function(event){
            var self = this;
            self.$el.find("#modalTerminateProcess").modal("show");
            var current_date = moment(new Date().toJSON().slice(0,10).replace(/-/g,'/'), 'yyyy/mm/dd'.toUpperCase(), true).format('DD/MM/YYYY')
            self.$el.find('#modalTerminateProcess #employee_termination_date').val(current_date);
            self.$el.find('#modalTerminateProcess #employee_termination_comments').ckeditor({
                removePlugins: 'sourcearea',
                height: '315px',
                width:'100%',
                resize_enabled : false,
                removePlugins: 'pastefromword',
                forcePasteAsPlainText : false,
                basicEntities : true,
                entities : true,
                entities_latin : false,
                entities_greek : false,
                entities_processNumerical : false,
                fillEmptyBlocks : function (element) {return true;},
            });
            CKEDITOR.instances['employee_termination_comments'].setData('');
            self.$el.find("#modalTerminateProcess .date_picker").each(function() {
                $(this).datepicker({
                    format: "dd/mm/yyyy",
                    autoclose: true,
                    todayBtn: "linked",
                });
            });
        },
        
        click_send_resignation_email: function(event){
            var self = this;
            rpc.query({
                model: 'employee.profile',
                method: 'send_resignation_letter',
                args: [self.EmployeeProfileId],
            }).then({});
        },
        
        render_supporting_documents: function(event){
            var self = this;
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_supporting_document_details',
                args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
            }).then(function(result) {
				self.is_resume_uploaded = false;
				//console.log('Render before',self.is_resume_uploaded)
				$.each(result,function(index){
					//console.log('Resume = ',result[index]['is_resume_uploaded'])
					result[index]['document_file_details'] = {
						'file_name':result[index]['document_file_name'],
						'file_size': formatBytes(result[index]['document_file_size'],2),
						'file_type': result[index]['document_file_name'].split('.').at(-1).trim(),
						'model':'employee.supporting.documents',
						'id':parseInt(result[index]['id'])
					}
					if(result[index]['is_resume_uploaded']){
						console.log('Inside if');self.is_resume_uploaded = true;
						}
				});
				//console.log('Render After',self.is_resume_uploaded)
				self.$el.find('.supporting_documents_card').empty().append(QWeb.render('employee_supporting_documents_template', {'supporting_documents_data':result,'data':self.data, session: session}))
				if (session.is_admin == false) {
	                if (self.employee_profile_status != 'Initiated') {
	                    self.$el.find('.supporting_doc_btn').remove();
	                }
				} 
            });
        },
        
        renderResignationDataButtons: function(event){
            var self = this;
            rpc.query({
                model: 'employee.resignation.documents',
                method: 'get_employee_resignation_details',
                args: [parseInt(self.EmployeeProfileId)],
            }).then(function(result) {
                self.$el.find('.resignationDataButtons').empty().append(QWeb.render('resignationButtons', {data: self.data, resignData: result['employee_resignation_details'], exitData: result['employee_exit_details'], session: session}))
            });
        },

        click_view_resignation_document: function(event){
            var self = this;
            var currentEle = $(event.currentTarget);
            if ($(event.currentTarget).attr('data') == undefined) {
                rpc.query({
                    model: 'employee.resignation.documents',
                    method: 'get_resignation_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id'),}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc').css('z-index',9999);
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                        self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc').css('z-index',9999);
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc').css('z-index',9999);
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc').css('z-index',9999);
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
        
        render_employee_audit_details: function(event){
            var self = this;
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_audit_details',
                args: [{'employee_id': self.EmployeeProfileId}],
            }).then(function(result) {
                self.$el.find('.employee_audit_trail_content').empty().append(QWeb.render('employee_profile_audit_table_template', {
                    'result': result,
                }));
                self.$el.find('#employee_profile_audit_table').dataTable({
                    "bInfo": false,
                    "bPaginate": true,
                    "bLengthChange": false,
                    "bFilter": false,
                    "order": [
                        [0, 'desc']
                    ],
                    "fnDrawCallback": function(oSettings) {
                        if (result.length <= 10) {
                            $('#employee_profile_audit_table_wrapper .dataTables_paginate').hide();
                        }
                    },
                    "columnDefs": [{
                            'orderData': [3],
                            'targets': [0]
                        },
                        {
                            'targets': [3],
                            'visible': false,
                            'searchable': false
                        }
                    ]
                });
            });
        },
        
        render_email_audit_details: function(event){
            var self = this;
            rpc.query({
                model: 'employee.profile',
                method: 'get_employee_email_audit_details',
                args: [{'employee_id': self.EmployeeProfileId}],
            }).then(function(result) {
                $.each(result,function(index){
                    if(result[index]['mail_cc'] != ''){
                        result[index]['mail_cc'] = result[index]['mail_cc'].replace(/[^A-Za-z0-9,.@_]/g, "");
                        result[index]['mail_cc'] = result[index]['mail_cc'].split(',');
                    }
                    if(result[index]['mail_to'] != ''){
                        result[index]['mail_to'] = result[index]['mail_to'].split(',');
                    }
                });
                
                self.$el.find('.employee_email_audit_trail_content').empty().append(QWeb.render('employee_profile_email_audit_table_template', {
                    'result': result, session: session
                }));
                self.$el.find('#employee_profile_email_audit_table').dataTable({
                    "bInfo": false,
                    "bPaginate": true,
                    "bLengthChange": false,
                    "bFilter": false,
                    "fnDrawCallback": function(oSettings) {
                        if (result.length <= 10) {
                            $('#employee_profile_email_audit_table_wrapper .dataTables_paginate').hide();
                        }
                    },
                    "order": [
                        [0, 'desc']
                    ],
                    "columnDefs": [{
                            'orderData': [6],
                            'targets': [0]
                        },
                        {
                            'targets': [6],
                            'visible': false,
                            'orderable': false,
                            'searchable': false
                        },
                    ]
                });
                if(self.data['status'] == 'Completed' || self.data['status'] == 'Assigned'){
                    self.$el.find(".emailAuditShowinReport").prop('disabled', 'true');
                }
            });
        },
        
        click_view_email_audit_subject: function(event){
            var self = this;
            self.$el.find('#modalEmailBodyData').modal('show');
            self.$el.find('#modalEmailBodyData').find('.modal-body').empty().append($(event.currentTarget).attr('email_body'));
        },
        
        click_view_employee_email_attach_document : function(event) {
            var self = this;
            var currentEle = $(event.currentTarget);
            if ($(event.currentTarget).attr('data') == undefined) {
                rpc.query({
                    model: 'employee.profile',
                    method: 'get_email_attachment_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id'),}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc').css('z-index',9999);
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                        self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc').css('z-index',9999);
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc').css('z-index',9999);
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc').css('z-index',9999);
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
        
        click_employee_audit_trail_tab_content: function(event){
            var self = this;
            self.render_employee_audit_details();
            //self.render_email_audit_details();
        },
        
        click_save_emp_termination_process_data: function(event){
            var self = this;
            var data = {};
            var validation_flag = true;
            data['terminated_date'] = self.$el.find('#modalTerminateProcess #employee_termination_date').val();
             data['terminated_reason'] = CKEDITOR.instances['employee_termination_comments'].getData();
             if(RemoveHTMLTags(data['terminated_reason']).trim() == ''){
                self.$el.find("#modalTerminateProcess #cke_employee_termination_comments").addClass('border-danger');
                validation_flag = false;
            } else {
                self.$el.find("#modalTerminateProcess #cke_employee_termination_comments").removeClass('border-danger');
            }
            if(validation_flag){
                rpc.query({
                    model: 'employee.profile',
                    method: 'initiate_terminate_process',
                    args: [{'employee_id': parseInt(self.EmployeeProfileId), 'data': data}],
                }).then(function(result) {
                    self.$el.find("#modalTerminateProcess").modal("hide");
                    self.renderResignationDataButtons();
                    if (result){
						self.$el.find('.termination_block').show();
						self.$el.find('.termination_block').find('.terminated_date_sec').text(data['terminated_date']);
						//CKEDITOR.instances['employee_termination_comments'].setData(data['terminated_reason']);
						self.$el.find('.termination_block').find('.terminated_reason_sec').text(RemoveHTMLTags(data['terminated_reason']).trim())
                        $.toast({
                            heading: 'Success',
                            text: 'Terminated Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 5000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
                    }
                });
            }
        },
        
        click_save_exit_process_data: function(event){
            var self = this;
            var data = {};
            var validation_flag = true;
            data['relieving_date'] = self.$el.find("#modalExitProcess #employee_relieving_date").val();
            data['resigning_date'] = self.$el.find("#modalExitProcess #employee_resigning_date").val();
            if(!data['relieving_date']){
                self.$el.find("#modalExitProcess #employee_relieving_date").addClass('border-danger');
                validation_flag = false;
            }else{
                self.$el.find("#modalExitProcess #employee_relieving_date").removeClass('border-danger');
            }
            if(!data['resigning_date']){
                validation_flag = false;
                self.$el.find("#modalExitProcess #employee_resigning_date").addClass('border-danger');
            }else{
                self.$el.find("#modalExitProcess #employee_resigning_date").removeClass('border-danger');
            }
            if(validation_flag){
                rpc.query({
                    model: 'employee.profile',
                    method: 'initiate_exit_process',
                    args: [{'employee_id': parseInt(self.EmployeeProfileId), 'data': data}],
                }).then(function(result) {
                    self.$el.find("#modalExitProcess").modal("hide");
                    self.renderResignationDataButtons();
                    if (result){
                        $.toast({
                            heading: 'Success',
                            text: 'Approved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 5000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
                    }
                });
            }
         },
          
          approve_employee_profile_form : function(event){
			  var self = this;
			  rpc.query({
                    model: 'employee.profile',
                    method: 'approve_employee_profile_form',
                    args: [parseInt(self.EmployeeProfileId)],
                }).then(function(result) {
					if (result){
						$.toast({
                            heading: 'Success',
                            text: 'Approved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            hideAfter : 5000, 
                            stack : 1,
                            loaderBg: '#FFB91D'  
                        });
                        self.start();
					}
				});
		  },
          
          save_employee_profile_form: function(event){
			var self = this;
            var tab_name = $(event.currentTarget).attr('tab_name');
            var employee_type = self.data['employee_internal_id'].toLocaleLowerCase().startsWith('x') ? 'Internal' : 'External';
            var error_message = '';
            var is_form_valid = true;
            self.validation_from = tab_name;
            var employee_obj = {};
            employee_obj['record_id'] = parseInt(self.EmployeeProfileId);
            employee_obj['employee_profile_data'] = {};
            if(self.validation_from == 'Personal Information' || self.validation_from == 'Submit'){
                var personal_information_data = self.get_personal_information_data();
               employee_obj['employee_profile_data'] =  $.extend(employee_obj['employee_profile_data'], personal_information_data['data']);
                if(personal_information_data['status'] == 'error'){
                    is_form_valid = false;
                    error_message += personal_information_data['error_message'];
                }
                var addr_information_data = self.get_addr_information_data();
                employee_obj['employee_profile_data'] =  $.extend(employee_obj['employee_profile_data'], addr_information_data['data']);
                if(addr_information_data['status'] != 'success'){
                    is_form_valid = false;
                    error_message += addr_information_data['error_message'];
                }
                var employee_family_members_data = self.get_employee_family_members_data();
                employee_obj['family_members_data'] = employee_family_members_data['data'];
                if(employee_family_members_data['status'] != 'success'){
                    is_form_valid = false;
                    error_message += employee_family_members_data['error_message'];
                }
             }
             if(self.validation_from == 'Bank Information' || self.validation_from == 'Submit'){
                var bank_information_data = self.get_bank_information_data();
                employee_obj['employee_profile_data'] =  $.extend(employee_obj['employee_profile_data'], bank_information_data['data']);
                if(bank_information_data['status'] != 'success'){
                    is_form_valid = false;
                    error_message += bank_information_data['error_message'];
                }
            }
            if(self.validation_from == 'Work Information' || self.validation_from == 'Submit'){
                var work_information_data = self.get_work_information_data();
                employee_obj['employee_profile_data'] =  $.extend(employee_obj['employee_profile_data'], work_information_data['data']);
                if(work_information_data['status'] != 'success'){
                    is_form_valid = false;
                    error_message += work_information_data['error_message'];
                }
            }
            if(self.validation_from == 'Submit'){
				var mandatory_education_fields = ['Secondary','Higher','Graduation'];
				var uploaded_education_types = [];
				var mandatory_identity_fields = employee_type == 'Internal' ? ['.aadhaar','.pan'] : ['.pan','.current_address_proof'];
				var mandatory_identity_fields_errors = employee_type == 'Internal' ? 'Aadhaar and PAN ' : 'PAN and Current Address Proof';
				var is_mandatory_identity = true;
				$.each(mandatory_identity_fields, function(index){
					if(!($(mandatory_identity_fields[index]+'_card_block').find('.card-body') && $(mandatory_identity_fields[index]+'_card_block').find('.card-body').length != 0)){
						is_mandatory_identity = false;
					}
				});
				$.each(self.education_details_data,function(index){
					if(mandatory_education_fields.includes(self.education_details_data[index]['education_type'])){
						uploaded_education_types.push(self.education_details_data[index]['education_type'])
					}
				});
				if(!(is_mandatory_identity)){
					is_form_valid = false;
					error_message += '<li> Please '+mandatory_identity_fields_errors+' Details </li>';
				}
				if((mandatory_education_fields.sort().join(',') != uploaded_education_types.sort().join(','))  && employee_type == 'Internal'){
					is_form_valid = false;
					error_message += '<li> Please Enter Secondary, Higher and Graduation Details </li>';
				}
				if(self.data){
					if(self.data['is_fresher'] == false){
						if(self.employment_details_data && self.employment_details_data.length == 0 && employee_type == 'Internal'){
							is_form_valid = false;
							error_message += '<li> Please Enter Employment Details </li>';
						}
					}
				}
				//console.log('Ins submit = ',self.is_resume_uploaded)
				if(!(self.is_resume_uploaded) && employee_type == 'Internal'){
					is_form_valid = false;
					error_message += '<li> Please Upload Resume in Supporting Documents </li>';
				}
			}
             if(is_form_valid == true || session.is_admin){
				var current_event = event;
				if(self.validation_from == 'Submit'){
					swal({
	                  title: "Are You Sure ?",
	                  text: "Once Submitted, You will not be able to modify the information provided !",
	                  type: "warning",
	                  showCancelButton: true,
	                  confirmButtonText: "Yes, Proceed!",
	                  confirmButtonColor: "var(--color-primary-dft)",
	                  closeOnConfirm: true,
	                },
	                function(isconfirm){
						if(isconfirm){
							rpc.query({
	                            model: 'employee.profile',
	                            method: 'validate_employment_details',
	                            args: [employee_obj],
	                        }).then(function(result) {
								if(result['status']){
									self.navigate_save_submit_data(current_event,employee_obj);
								}
								else{
									$.toast({
	                                    text: '<div style="text-align:left; text-justify: inter-word;">'+result['warning_message']+'</div>',
	                                    heading: 'Validation Error(s) !',
	                                    showHideTransition: 'slide',
	                                    icon: 'error',
	                                    position: 'top-right', 
	                                    loader: true,  
	                                    hideAfter : 5000, 
	                                    stack : 1,
	                                    loaderBg: '#FFB91D'  
	                                });
								}
							});
							//self.navigate_save_submit_data(current_event,employee_obj);
						}
					});
				}
				else{
					self.navigate_save_submit_data(event,employee_obj);
				}
			 }
			 else{
				$.toast({
                        text: '<div style="text-align:left; text-justify: inter-word;">'+error_message+'</div>',
                        heading: 'Validation Error(s) !',
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        hideAfter : 5000, 
                        stack : 1,
                        loaderBg: '#FFB91D'  
                    });
			}
		  },
		  
		  navigate_save_submit_data: function(event,employee_obj){
				var self = this;
				rpc.query({
                    model: 'employee.profile',
                    method: self.validation_from == 'Submit' ? 'submit_employee_profile_data' : 'save_employee_profile_data',
                    args: [employee_obj],
                }).then(function(result) {
					if (result){
						if($(event.currentTarget).hasClass('nextEmployeeTab')){
							self.$el.find('.list-leftSteps.nav-pills > .active').next('li').find('a').trigger('click');
            				$('body').scrollTop(self.$el.find('.site-content').offset().top);
						}
						else{
							$.toast({
	                            heading: 'Success',
	                            text: self.validation_from == 'Submit' ? 'Submitted Successfully' : 'Saved Successfully',
	                            showHideTransition: 'slide',
	                            icon: 'success',
	                            position: 'top-right', 
	                            loader: true,  
	                            hideAfter : 5000, 
	                            stack : 1,
	                            loaderBg: '#FFB91D'  
	                        });
						}
						if(self.validation_from == 'Submit'){
							self.start();
						}
					}
				});
		  },
		  
		  get_personal_information_data: function(event) {
            var self = this;
            var form_data = {};
            var return_data = {};
            var employee_type = self.data['employee_internal_id'].toLocaleLowerCase().startsWith('x') ? 'Internal' : 'External';
            var validate_form_data = true;
            var error_message = '';
            var name_pattern = new RegExp("^[a-zA-Z ][a-zA-Z0-9 ]*$");
            var pan_regex = /[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}$/;
	                    
            form_data['employee_internal_id'] = self.data['employee_internal_id'];
            form_data['image'] = self.image;
            form_data['image_name'] = self.imagename;
            form_data['email'] = self.data['email']; 
            form_data['personal_email'] = self.$el.find('#employee_email').val().trim();
            form_data['designation'] = self.data['designation'];
            form_data['date_of_joining'] = self.data['date_of_joining'];
            form_data['name_as_per_pan'] = self.$el.find('#employee_name_as_per_pan').val().trim(); 
            form_data['first_name'] = self.data['first_name'];
            form_data['last_name'] = self.data['last_name']; 
            if(session.is_admin){
            	form_data['first_name'] = self.$el.find('#employee_first_name').val().trim();
                form_data['last_name'] = self.$el.find('#employee_last_name').val().trim();
            }
            form_data['middle_name'] = self.$el.find('#employee_middle_name').val().trim();
            form_data['mobile_country_code'] = self.country_code;
            form_data['mobile'] = self.$el.find('#employee_mobile').val().replace(self.country_code,'').trim().replace(' ','');
            form_data['alternate_mobile_country_code'] = self.alt_country_code;
            form_data['alternate_mobile'] = self.$el.find('#employee_alternate_mobile').val().replace(self.alt_country_code,'').trim().replace(' ','');
            form_data['gender'] = self.$el.find('#employee_gender').val();
            form_data['date_of_birth'] = self.$el.find('#employee_date_of_birth').val();
            form_data['actual_date_of_birth'] = self.$el.find('#employee_actual_date_of_birth').val();
            form_data['age'] = self.$el.find('#employee_age').val();
            form_data['marital_status'] = self.$el.find('#employee_marital_status').val();
            form_data['is_fresher'] = self.$el.find('.is_fresher').prop('checked');
            form_data['blood_group'] = self.$el.find('#employee_blood_group').val();
            
            if (self.$el.find('#employee_nationality').val()){
                //form_data['nationality'] = self.$el.find('#employee_nationality_value').val();
                form_data['nationality_id'] = parseInt(self.$el.find('#employee_nationality').val());
            }
            else{
                self.$el.find('#employee_nationality_value').val('');
                self.$el.find('#employee_nationality').val('');
                //form_data['nationality'] = self.$el.find('#employee_nationality_value').val();
                form_data['nationality_id'] = parseInt(self.$el.find('#employee_nationality').val());
            }
            form_data['permanent_account_number'] = self.$el.find('#employee_permanent_account_number').val();
            
            //Personal Validation 
            if((form_data['name_as_per_pan'].length < 3  || form_data['name_as_per_pan'].length == '') && employee_type != 'External'){
				validate_form_data = false;
				self.$el.find('#employee_name_as_per_pan').addClass('border-danger');
	            error_message += '<li>Please Enter Valid Name as per PAN Card </li> \n\n';
			}
            else{
				if((form_data['name_as_per_pan'] && !name_pattern.test(form_data['name_as_per_pan'])) && employee_type != 'External'){
	                validate_form_data = false;
	                self.$el.find('#employee_name_as_per_pan').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Name as per PAN Card (No Special Characters Allowed)</li> \n\n';
                }
                else{
					self.$el.find('#employee_name_as_per_pan').removeClass('border-danger');
				}
            }
            if(form_data['middle_name'] && !name_pattern.test(form_data['middle_name'])){
                validate_form_data = false;
                error_message += '<li>Please Enter Valid Middle Name (No Special Characters Allowed)</li> \n\n';
            }
          /*  if(session.is_admin){
            	if(form_data['first_name'] && !name_pattern.test(form_data['first_name'])){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Valid First Name (No Special Characters Allowed)</li> \n\n';
                }
            	if(!form_data['first_name']){
            		validate_form_data = false;
                    error_message += '<li>Please Enter Valid First Name</li> \n\n';
            	}
            	if(form_data['last_name'] && !name_pattern.test(form_data['last_name'])){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Valid Last Name (No Special Characters Allowed)</li> \n\n';
                }
            	if(!form_data['last_name']){
            		validate_form_data = false;
                    error_message += '<li>Please Enter Valid Last Name</li> \n\n';
            	}
            }*/
            if(form_data['mobile'].length < 8){
                validate_form_data = false;
                error_message += '<li>Please Enter Valid Mobile Number</li> \n\n';
            }
            if(form_data['alternate_mobile']){
                if(form_data['alternate_mobile'].length < 8){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Valid Alternate Mobile Number</li> \n\n';
                }
            }
            if(form_data['gender'].length == 0 || form_data['gender'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_gender').addClass('border-danger');
                error_message += '<li>Please Select Gender</li> \n\n';
            }
            else{
                self.$el.find('#employee_gender').removeClass('border-danger');
            }
            if(form_data['date_of_birth'].length == 0){
                validate_form_data = false;
                self.$el.find('#employee_date_of_birth').addClass('border-danger');
                error_message += '<li>Please Enter Date Of Birth</li> \n\n';
            }
            else{
                self.$el.find('#employee_date_of_birth').removeClass('border-danger');
            }
            if(form_data['marital_status'].length == 0 || form_data['marital_status'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_marital_status').addClass('border-danger');
                error_message += '<li>Please Select Marital Status</li> \n\n';
            }
            else{
                self.$el.find('#employee_marital_status').removeClass('border-danger');
            }
            if((form_data['blood_group'].length == 0 || form_data['blood_group'] == '') && employee_type != 'External'){
                validate_form_data = false;
                self.$el.find('#employee_blood_group').addClass('border-danger');
                error_message += '<li>Please Select Blood Group</li> \n\n';
            }
            else{
                self.$el.find('#employee_blood_group').removeClass('border-danger');
            }
            if(form_data['permanent_account_number'].length == 0 || form_data['permanent_account_number'].length == ''){
                validate_form_data = false;
                self.$el.find('#employee_permanent_account_number').addClass('border-danger');
                error_message += '<li>Please Enter Permanent Account Number</li> \n\n';
            }
            else{
				if(!pan_regex.test(form_data['permanent_account_number'])){    
					validate_form_data = false;
	                self.$el.find('#employee_permanent_account_number').addClass('border-danger');
	                error_message += '<li>Please Enter Valid Permanent Account Number</li> \n\n';
                 } 
                 else{
					self.$el.find('#employee_permanent_account_number').removeClass('border-danger');
                }
            }
            if(form_data['nationality_id'].length == 0 || form_data['nationality_id'] == ''){
                validate_form_data = false;
                self.$el.find('#employee_nationality_value').addClass('border-danger');
                error_message += '<li>Please Select Nationality</li> \n\n';
            }
            else{
                self.$el.find('#employee_nationality_value').removeClass('border-danger');
            }
            if(!form_data['image_name'] || !form_data['image']){
                validate_form_data = false;
                error_message += '<li>Please Upload Your Recent Photograph</li> \n\n';
            }
            if(validate_form_data){
                return_data['status'] = 'success';
                return_data['error_message'] = error_message;
                return_data['data'] = form_data;
                return return_data;
            }
            else{
                if(error_message != ''){
                    return_data['status'] = 'error';
                    return_data['error_message'] = error_message;
                    return_data['data'] = form_data;
                    return return_data;
                }
            }
        },
        
        get_addr_information_data: function(event) {
            var self = this;
            var form_data = {};
            var return_data = {};
            var employee_type = self.data['employee_internal_id'].toLocaleLowerCase().startsWith('x') ? 'Internal' : 'External';
            var validate_form_data = true;
            var error_message = '';
            var name_pattern = new RegExp("^[a-zA-Z ][a-zA-Z0-9 ]*$");
            form_data['is_addresses_same'] = self.$el.find('#addressflexSwitchCheckChecked').prop('checked');
            form_data['permanent_address_street'] = self.$el.find('#employee_permanent_address_street').val();
            form_data['permanent_address_street2'] = self.$el.find('#employee_permanent_address_street2').val();
            form_data['permanent_address_city'] = self.$el.find('#employee_permanent_address_city').val();
            form_data['permanent_address_landmark'] = self.$el.find('#employee_permanent_address_landmark').val();
            if (self.$el.find('#employee_permanent_address_state_id').val())
                form_data['permanent_address_state_id'] = parseInt(self.$el.find('#employee_permanent_address_state_id').val());
            if (self.$el.find('#employee_permanent_address_country_id').val())
                form_data['permanent_address_country_id'] = parseInt(self.$el.find('#employee_permanent_address_country_id').val());
            form_data['permanent_address_zipcode'] = self.$el.find('#employee_permanent_address_zipcode').val();
            
            if(self.$el.find('#employee_current_address_street').val())
                form_data['current_address_street'] = self.$el.find('#employee_current_address_street').val().trim();
            else
                form_data['current_address_street'] = self.$el.find('#employee_current_address_street').val();
            if(self.$el.find('#employee_current_address_street2').val())
                form_data['current_address_street2'] = self.$el.find('#employee_current_address_street2').val().trim();
            else
                form_data['current_address_street2'] = self.$el.find('#employee_current_address_street2').val();
            if(self.$el.find('#employee_current_address_city').val())
                form_data['current_address_city'] = self.$el.find('#employee_current_address_city').val().trim();
            else
                form_data['current_address_city'] = self.$el.find('#employee_current_address_city').val();
            if (self.$el.find('#employee_current_address_state_id').val())
                form_data['current_address_state_id'] = parseInt(self.$el.find('#employee_current_address_state_id').val());
            if (self.$el.find('#employee_current_address_country_id').val())
                form_data['current_address_country_id'] = parseInt(self.$el.find('#employee_current_address_country_id').val());
            if(self.$el.find('#employee_current_address_zipcode').val())
                form_data['current_address_zipcode'] = self.$el.find('#employee_current_address_zipcode').val().trim();
            else
                form_data['current_address_zipcode'] = self.$el.find('#employee_current_address_zipcode').val();
            
            // ADDRESS DATA VALIDATIONS
            var addr_block_exists = self.$el.find('#Addressinfo') && self.$el.find('#Addressinfo').length != 0
            if(addr_block_exists != false && employee_type != 'External'){
                if(form_data['permanent_address_street'].length==0 || form_data['permanent_address_street2'].length < 3 || form_data['permanent_address_zipcode'].length==0|| form_data['permanent_address_city'].length==0){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Valid Permanent Address Street, City and Zipcode</li> \n\n';
                    self.$el.find('#employee_permanent_address_street').addClass('border-danger');
                    self.$el.find('#employee_permanent_address_street2').addClass('border-danger');
                    self.$el.find('#employee_permanent_address_zipcode').addClass('border-danger');
                    self.$el.find('#employee_permanent_address_city').addClass('border-danger');
                }
                else{
					self.$el.find('#employee_permanent_address_street').removeClass('border-danger');
                    self.$el.find('#employee_permanent_address_street2').removeClass('border-danger');
                    self.$el.find('#employee_permanent_address_zipcode').removeClass('border-danger');
                    self.$el.find('#employee_permanent_address_city').removeClass('border-danger');
				}
				if(self.$el.find('#employee_permanent_address_state_id').val() == '' || self.$el.find('#employee_permanent_address_state_id').val() == null || self.$el.find('#employee_permanent_address_country_id').val() == '' || self.$el.find('#employee_permanent_address_country_id').val() == null){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Permanent Adress State/Country</li> \n\n';
                    self.$el.find('#employee_profile_div_permanent_address_state_id > div > span > span.selection > span').addClass('border-danger');
                    self.$el.find('#employee_profile_div_permanent_address_country_id > div > span > span.selection > span').addClass('border-danger');
                }
                else{
					self.$el.find('#employee_profile_div_permanent_address_state_id > div > span > span.selection > span').removeClass('border-danger');
                    self.$el.find('#employee_profile_div_permanent_address_country_id > div > span > span.selection > span').removeClass('border-danger');
				}
                 
                if(form_data['current_address_street'].length==0 || form_data['current_address_street2'].length < 3 || form_data['current_address_zipcode'].length==0|| form_data['current_address_city'].length==0){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Valid Current Address Street, City and Zipcode</li> \n\n';
                    self.$el.find('#employee_current_address_street').addClass('border-danger');
                    self.$el.find('#employee_current_address_street2').addClass('border-danger');
                    self.$el.find('#employee_current_address_zipcode').addClass('border-danger');
                    self.$el.find('#employee_current_address_city').addClass('border-danger');
                }
                else{
					self.$el.find('#employee_current_address_street').removeClass('border-danger');
                    self.$el.find('#employee_current_address_street2').removeClass('border-danger');
                    self.$el.find('#employee_current_address_zipcode').removeClass('border-danger');
                    self.$el.find('#employee_current_address_city').removeClass('border-danger');
				}
                if(self.$el.find('#employee_current_address_state_id').val() == '' || self.$el.find('#employee_current_address_state_id').val() == null || self.$el.find('#employee_current_address_country_id').val() == '' || self.$el.find('#employee_current_address_country_id').val() == null){
                    validate_form_data = false;
                    error_message += '<li>Please Enter Current Adress State/Country</li> \n\n';
                    self.$el.find('#employee_profile_div_current_address_state_id > div > span > span.selection > span').addClass('border-danger');
                    self.$el.find('#employee_profile_div_current_address_country_id > div > span > span.selection > span').addClass('border-danger');
                }
                else{
					self.$el.find('#employee_profile_div_current_address_state_id > div > span > span.selection > span').removeClass('border-danger');
                    self.$el.find('#employee_profile_div_current_address_country_id > div > span > span.selection > span').removeClass('border-danger');
				}
	        }
	        if(validate_form_data){
	            return_data['status'] = 'success';
	            return_data['error_message'] = error_message;
	            return_data['data'] = form_data;
	            return return_data;
	        }
	        else{
	            if(error_message != ''){
	                return_data['status'] = 'error';
	                return_data['error_message'] = error_message;
	                return_data['data'] = form_data;
	                return return_data;
	            }
	        }   
        },
        
        get_employee_family_members_data: function() {
            var self = this;
            var employee_type = self.data['employee_internal_id'].toLocaleLowerCase().startsWith('x') ? 'Internal' : 'External';
            var family_members_data = [];
            var return_data = {};
            var error_message = '';
            var validate_emergency_contact = [];
            var validate_family_members_data = [];
           	self.$el.find(".save_editable_employee_family_member").click();
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    var family_members_dict = {};
                    family_members_dict['id'] = $(this).find('td input#employee_family_member_id').val();
                    family_members_dict['first_name'] = $(this).find('td label#employee_family_member_first_name').text().trim();
                    family_members_dict['last_name'] = $(this).find('td label#employee_family_member_last_name').text().trim();
                    family_members_dict['relationship'] = $(this).find('td label#employee_family_member_relationship').text().trim();
                    family_members_dict['date_of_birth'] = $(this).find('td label#employee_family_member_dob').text().trim();
                    family_members_dict['age'] = $(this).find('td label#employee_family_member_age').text().trim();
                    family_members_dict['contact_number'] = $(this).find('td label#employee_family_member_contact_number').text().trim();
                    family_members_dict['is_emergency_contact'] = $(this).find('td input#employee_family_member_emergency_contact').prop("checked");
                    if(family_members_dict['first_name'] && family_members_dict['relationship']){ //&& family_members_dict['contact_number']
                        family_members_data.push(family_members_dict);
                    }
                    else{
						validate_family_members_data.push('error')
					}
                    if(family_members_dict['is_emergency_contact']){
						validate_emergency_contact.push(family_members_dict['is_emergency_contact'])
					}
				});
            }
            var fmly_mmbr_block_exists = self.$el.find('.family_members_card_block') && self.$el.find('.family_members_card_block').length != 0
            if(fmly_mmbr_block_exists != false){
				//External Consultant Validation is not considered
				if(employee_type == 'External'){
					return_data['status'] = 'success';
	                return_data['error_message'] = error_message;
	                return_data['data'] = family_members_data;
	                return return_data;
                }
                else{
		            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
						if(validate_emergency_contact.length > 0 && validate_family_members_data.length == 0){ //Atleast one member is emergency contact
		                    return_data['status'] = 'success';
		                    return_data['error_message'] = error_message;
		                    return_data['data'] = family_members_data;
		                    return return_data;
						}
						else{
							if(validate_family_members_data.length > 0){
		                        return_data['status'] = 'error';
		                        return_data['error_message'] = '<li>Please Enter First Name, Contact Number and Select a Relationship from Family Member Information</li>';
		                        return_data['data'] = family_members_data; //false;
		                        return return_data;
							}
							else{
		                        return_data['status'] = 'error';
		                        return_data['error_message'] = '<li>Please Check Atleast One Member as Emergency Contact from Family Member Information</li>';
		                        return_data['data'] = family_members_data; //false;
		                        return return_data;
			                }
						}
					}
					else{
						return_data['status'] = 'error';
		                return_data['error_message'] = '<li>Please Enter Atleast One Family Member Information</li>';
		                return_data['data'] = family_members_data; //false;
		                return return_data;
					}
				}
            }
            else{
                return_data['status'] = 'success';
                return_data['error_message'] = error_message;
                return_data['data'] = [];
                return return_data;
            }
        },
        
        get_bank_information_data: function(event) {
            var self = this;
            var form_data = {};
            var return_data = {};
            var validate_form_data = true;
            var error_message = '';
            
            if(self.$el.find('#employee_profile_ifsc_code').val())
                form_data['ifsc_code'] = self.$el.find('#employee_profile_ifsc_code').val().trim();
            else
                form_data['ifsc_code'] = self.$el.find('#employee_profile_ifsc_code').val();
            form_data['bank_name'] = self.$el.find('#employee_profile_bank_name').val();
            form_data['branch_name'] = self.$el.find('#employee_profile_branch_name').val();
            form_data['branch_address'] = self.$el.find('#employee_profile_bank_address').val();
            form_data['branch_city'] = self.$el.find('#employee_profile_branch_city').val();
            if (self.$el.find('#employee_profile_bank_state').val())
                form_data['branch_state'] = self.$el.find('#employee_profile_bank_state').val();
            if (self.$el.find('#employee_profile_bank_country').val())
                form_data['branch_country'] = self.$el.find('#employee_profile_bank_country').val();
            //form_data['branch_state'] = self.$el.find('#employee_profile_bank_state').val();
            //form_data['branch_country'] = self.$el.find('#employee_profile_bank_country').val();
            form_data['branch_zipcode'] = self.$el.find('#employee_profile_bank_zipcode').val();
            if(self.$el.find('#employee_profile_bank_account_name').val())
                form_data['bank_account_number'] = self.$el.find('#employee_profile_bank_account_name').val().trim();
           else
                form_data['bank_account_number'] = self.$el.find('#employee_profile_bank_account_name').val();
           if(self.$el.find('#employee_profile_name_as_per_bank_records').val())
                form_data['name_as_per_bank_records'] = self.$el.find('#employee_profile_name_as_per_bank_records').val().trim();
            else
                form_data['name_as_per_bank_records'] = self.$el.find('#employee_profile_name_as_per_bank_records').val();
            if(self.$el.find('#employee_profile_bank_account_type').val())
                form_data['bank_account_type'] = self.$el.find('#employee_profile_bank_account_type').val().trim();
            else
                form_data['bank_account_type'] = self.$el.find('#employee_profile_bank_account_type').val();
            var bank_block_exists = self.$el.find('.bank_info_details_nav_item_icon_label') && self.$el.find('.bank_info_details_nav_item_icon_label').length != 0
            if(bank_block_exists){
                if(form_data['ifsc_code'].length == 0 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_ifsc_code').addClass('border-danger');
                    error_message += '<li>Please Enter IFSC Code</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_ifsc_code').removeClass('border-danger');
                }
                if(form_data['bank_account_number'].length == 0 || form_data['name_as_per_bank_records'].length == 0 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_bank_account_name').addClass('border-danger');
                    error_message += '<li>Please Enter Account Number / Name (As Per Bank Records)</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_bank_account_name').removeClass('border-danger');
                }
                if(form_data['name_as_per_bank_records'].length < 3 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_name_as_per_bank_records').addClass('border-danger');
                    error_message += '<li>Please Enter Valid Name (As Per Bank Records)</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_name_as_per_bank_records').removeClass('border-danger');
                }
                if(form_data['bank_account_type'].length == 0 || form_data['bank_account_type'] == ''){
                    validate_form_data = false;
                    error_message += '<li>Please Select Account Type</li> \n\n';
                    self.$el.find('#employee_profile_bank_account_type').addClass('border-danger');
                }else{
                    self.$el.find('#employee_profile_bank_account_type').removeClass('border-danger');
                }
                
                if(form_data['branch_address'].length == 0 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_bank_address').addClass('border-danger');
                    error_message += '<li>Please Enter Bank Branch Address</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_bank_address').removeClass('border-danger');
                }
                
                if(form_data['branch_city'].length == 0 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_branch_city').addClass('border-danger');
                    error_message += '<li>Please Enter Bank Branch City</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_branch_city').removeClass('border-danger');
                }
                
                if(form_data['branch_state'] == '' || form_data['branch_state'] == null){
                    validate_form_data = false;
                    //self.$el.find('#employee_profile_bank_state').addClass('border-danger');
                    self.$el.find('#employee_profile_bank_state_div > div > span > span.selection > span').addClass('border-danger');
                    error_message += '<li>Please Enter Bank Branch State</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_bank_state_div > div > span > span.selection > span').removeClass('border-danger');
                }
                
                if(form_data['branch_country'] == '' || form_data['branch_country'] == null){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_bank_country_div > div > span > span.selection > span').addClass('border-danger');
                    error_message += '<li>Please Enter Bank Branch Country</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_bank_country_div > div > span > span.selection > span').removeClass('border-danger');
                }
                
                if(form_data['branch_zipcode'].length == 0 ){
                    validate_form_data = false;
                    self.$el.find('#employee_profile_bank_zipcode').addClass('border-danger');
                    error_message += '<li>Please Enter Bank Branch Zipcode</li> \n\n';
                }else{
                    self.$el.find('#employee_profile_bank_zipcode').removeClass('border-danger');
                }
            }
            if(self.valid_ifsc != true){
                validate_form_data = false;
                error_message += '<li>Please Enter Valid IFSC Code</li> \n\n';
            }
            if(validate_form_data){
                return_data['status'] = 'success';
                return_data['error_message'] = error_message;
                return_data['data'] = form_data;
                return return_data;
            }
            else{
                if(error_message != ''){
                    return_data['status'] = 'error';
                    return_data['error_message'] = error_message;
                    return_data['data'] = form_data;
                    return return_data;
                }
            }
        },
        
        get_work_information_data: function(event){
			var self = this;
			var employee_type = self.data['employee_internal_id'].toLocaleLowerCase().startsWith('x') ? 'Internal' : 'External';
            var form_data = {};
            var return_data = {};
            var validate_form_data = true;
            var error_message = '';
            
            if (self.$el.find('.employmentSignedOfferLetterDocRows .DocContent_doc').attr('file_name')){
	            form_data['signed_offer_letter'] = self.$el.find('.employmentSignedOfferLetterDocRows .DocContent_doc').attr('data');
	            form_data['signed_offer_letter_name'] = self.$el.find('.employmentSignedOfferLetterDocRows .DocContent_doc').attr('file_name');
            }
            else{
				if(employee_type == 'Internal'){
					form_data['signed_offer_letter'] = '';
		            form_data['signed_offer_letter_name'] = false;
	                error_message += '<li>Please Upload Signed Offer Letter \n\n';
	                validate_form_data = false;
                }
			}
			
			if (self.$el.find('.employee_InsuranceCardDocRows .DocContent_doc').attr('file_name')){
                form_data['employee_insurance_doc'] = self.$el.find('.employee_InsuranceCardDocRows .DocContent_doc').attr('data');
                form_data['employee_insurance_doc_name'] = self.$el.find('.employee_InsuranceCardDocRows .DocContent_doc').attr('file_name');
            }
			
			if(session.is_admin){
				form_data['pf_account_number'] =  self.$el.find("#employee_pf_account_number").val();
				form_data['universal_account_number'] =  self.$el.find("#employee_universal_account_number").val();
			}
			
			
			if(self.$el.find("#employee_work_location").val()){
				if(session.is_admin){
                	form_data['work_location'] =  self.$el.find("#employee_work_location").val();
                }
                self.$el.find("#employee_work_location").removeClass('border-danger');
            }/*else{
				if(employee_type == 'Internal'){
	                error_message += '<li>Please Enter Work Location \n\n';
	                self.$el.find("#employee_work_location").addClass('border-danger');
	                validate_form_data = false;
                }
            }*/
            if(self.$el.find("#employee_insurance_policy_number").val()){
				if(session.is_admin){
                	form_data['insurance_policy_number'] = self.$el.find("#employee_insurance_policy_number").val();
                }
                self.$el.find("#employee_insurance_policy_number").removeClass('border-danger');
            }/*else{
				if(employee_type == 'Internal'){
	                error_message += '<li>Please Enter Insurance Policy Number \n\n';
	                self.$el.find("#employee_insurance_policy_number").addClass('border-danger');
	                validate_form_data = false;
                }
            }*/
            if (self.$el.find('#employeeTypeId').val()){
                form_data['employee_type_id'] = parseInt(self.$el.find('#employeeTypeId').val());
                self.$el.find('div.employee_type_div > div > span > span.selection > span').removeClass('border-danger');
            }
            else{
				if(employee_type == 'Internal'){
					error_message += '<li>Please Select Employee Type \n\n';
	                self.$el.find('div.employee_type_div > div > span > span.selection > span').addClass('border-danger');
	                validate_form_data = false;
                }
			}
            if(session.is_admin){
            	form_data['email'] = self.$el.find("#employee_work_email").val().trim();
            }
            if(validate_form_data){
                return_data['status'] = 'success';
                return_data['error_message'] = error_message;
                return_data['data'] = form_data;
                return return_data;
            }
            else{
                if(error_message != ''){
                    return_data['status'] = 'error';
                    return_data['error_message'] = error_message;
                    return_data['data'] = form_data;
                    return return_data;
                }
            }
		},
		
		click_send_termination_email: function(event){
            var self = this;
            var personal_email = (self.data && self.data['personal_email']) ? self.data['personal_email'] : '';
            var work_email = (self.data && self.data['email']) ? ','+self.data['email'] : '';
            self.do_action({
                type: 'ir.actions.client',
                tag: "send.email.general.purpose",
                name: 'Send Termination Mail',
                target: 'new',
                email_to: personal_email+work_email,
                employeeId: self.EmployeeProfileId,
                showEmailTemplate: true,
                showEmailCC : true,
                showEmailToDpd : false,
                recordType : 'termination',
            }).then(function(res){
                $(".o_technical_modal.show").addClass("send_email_modal");  
                $(".send_email_modal").find(".modal-dialog").attr('style','max-width:70% !important')
            });
        },

        click_add_reimbursement_documents_row: function(event) {
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.popup.view',
                name: 'Add Reimbursement Data',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                reimbursementId: false,
            },{'on_close':function(e){
                self.render_reimbursement_details();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_modal");
                $(".o_technical_modal.show.reimbursement_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".reimbursement_modal").find(".o_action").removeClass("o_action");
            });
        },

        click_edit_reimburse_row: function(event) {
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.popup.view',
                name: 'Add Reimbursement Data',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                reimbursementId: $(event.currentTarget).attr('data_id'),
            },{'on_close':function(e){
                self.render_reimbursement_details();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_modal");
                $(".o_technical_modal.show.reimbursement_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".reimbursement_modal").find(".o_action").removeClass("o_action");
            });
        },

        change_employee_img: function(event) {
            var self = this;
            var fileName = $(event.currentTarget).val().split("\\").pop();
            var file = self.$(event.currentTarget).prop('files')[0];
            if (fileName && validate_Imageupload($(event.currentTarget).val())) {
                var reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = function(upload) {
                    if (upload.total <= session.max_file_upload_size) {
                        self.imageChanged = true;
                        self.$el.find('.image_size_warning').show();
                        self.$el.find('.image_size_warning').removeClass('text-danger');
                        self.$el.find('.image_filetype_warning').hide();
                        self.image = upload.target.result.split(',')[1];
                        self.imagename = file.name;
                        self.$el.find('#nonemptyImageDataLabel').text(self.imagename);
                        self.$el.find('.img-pp').removeAttr('src');
                        self.$el.find('.img-pp').attr('src', "data:image/png;base64," + self.image);
                    } else {
                        self.$el.find('.image_size_warning').show();
                        self.$el.find('.image_size_warning').addClass('text-danger');
                        self.$el.find('.image_filetype_warning').hide();
                    }
                };
            }
            else{
                self.$el.find('.image_filetype_warning').show();
                self.$el.find('.image_size_warning').hide();
            }
        },

        click_is_family_insuredflexSwitchCheckChecked: function(event) {
            var self = this;
            var currEvent = event;
            var emp_is_family_insured = self.$el.find('#is_family_insuredflexSwitchCheckChecked').prop('checked');
            $.ajax({
                  type: 'POST',
                  url: "/update_employee_family_insurance_data",
                  data: JSON.stringify({data_id: parseInt(self.EmployeeProfileId), is_family_insured: emp_is_family_insured}),
                  beforeSend: function(xhr){xhr.setRequestHeader('Content-Type', 'application/json');},
                  dataType: "json",
                  success: function(data) {
                      framework.unblockUI();
//                      self.renderResignationDataButtons();
                  },
                  error:function(data) {
                      framework.unblockUI();
//                      self.renderResignationDataButtons();
                  }
            });
        },

        click_isactiveflexSwitchCheckChecked: function(event) {
            var self = this;
            var currEvent = event;
            var emp_is_active = self.$el.find('#isactiveflexSwitchCheckChecked').prop('checked');
            $.ajax({
                  type: 'POST',
                  url: "/update_employee_active_data",
                  data: JSON.stringify({data_id: parseInt(self.EmployeeProfileId), is_active: emp_is_active}),
                  beforeSend: function(xhr){xhr.setRequestHeader('Content-Type', 'application/json');},
                  dataType: "json",
                  success: function(data) {
                      framework.unblockUI();
                      self.renderResignationDataButtons();
                  },
                  error:function(data) {
                      framework.unblockUI();
                      self.renderResignationDataButtons();
                  }
            });
        },
        
        addressFlexChanged: function(event) {
            var self = this;
            var currEvent = event;
            var address_check = self.$el.find('#addressflexSwitchCheckChecked').prop('checked');
            if (address_check == true) {
                self.$el.find('.current_address').prop('disabled', 'true');
                self.$el.find('#employee_current_address_street').val(self.$el.find('#employee_permanent_address_street').val());
                self.$el.find('#employee_current_address_street2').val(self.$el.find('#employee_permanent_address_street2').val());
                self.$el.find('#employee_current_address_zipcode').val(self.$el.find('#employee_permanent_address_zipcode').val());
                self.$el.find('#employee_current_address_city').val(self.$el.find('#employee_permanent_address_city').val());
                self.$el.find('#employee_current_address_landmark').val(self.$el.find('#employee_permanent_address_landmark').val());
                self.$el.find('#employee_current_duration_of_stay_from').val(self.$el.find('#employee_permanent_duration_of_stay_from').val());
                self.$el.find('#employee_current_duration_of_stay_to').val(self.$el.find('#employee_permanent_duration_of_stay_to').val());
                var perm_stay = self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val();
                if (perm_stay){
                var curr_nature_of_stay_radio_id = 'employee_nature_of_stay_'+perm_stay.toLowerCase();
                $('input:radio[id="'+curr_nature_of_stay_radio_id+'"]').prop('checked',true).change();
                self.$el.find('input[name=employee_current_nature_of_stay]').filter('[value="' + (self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val()) + '"]').attr('checked', true);
                }
                if(self.$el.find('#employee_permanent_address_country_id').select9('data').length > 0){
                    var $countryOption = $("<option selected='selected'></option>").val(self.$el.find('#employee_permanent_address_country_id').select9('data')[0]['id']).text(self.$el.find('#employee_permanent_address_country_id').select9('data')[0]['text']);
                    self.$el.find('#employee_current_address_country_id').append($countryOption).trigger('change');
                }
                if(self.$el.find('#employee_permanent_address_state_id').select9('data').length > 0){
                    var $stateOption = $("<option selected='selected'></option>").val(self.$el.find('#employee_permanent_address_state_id').select9('data')[0]['id']).text(self.$el.find('#employee_permanent_address_state_id').select9('data')[0]['text']);
                    self.$el.find('#employee_current_address_state_id').append($stateOption).trigger('change');
                }
            } else{
                self.$el.find('.current_address').removeAttr('disabled');
                self.$el.find('#employee_current_address_street').val('');
                self.$el.find('#employee_current_address_street2').val('');
                self.$el.find('#employee_current_address_zipcode').val('');
                self.$el.find('#employee_current_address_city').val('');
                self.$el.find('#employee_current_address_landmark').val('');
                self.$el.find('#employee_current_duration_of_stay_from').val('');
                self.$el.find('#employee_current_duration_of_stay_to').val('');
                self.$el.find('input[name=employee_current_nature_of_stay]').prop('checked', false);
                self.$el.find('#employee_current_address_country_id').val(null).trigger('change');
                self.$el.find('#employee_current_address_state_id').val(null).trigger('change');
                self.$el.find('#employee_profile_div_current_nature_of_location_other').hide();
                }
                self.change_employee_address_information_data(currEvent)
        },
        
        change_employee_address_information_data: function(event){
            var self = this;
            setTimeout(function(){
            if($(event.currentTarget).hasClass('permanent_address') || self.$el.find('#addressflexSwitchCheckChecked').prop('checked')){
                var address_line_1 = '';
                var address_line_2 = '';
                var city = '';
                var state = '';
                var country = ''; 
                var zipcode = '';
                var nature_of_stay_label = self.$el.find('#employee_profile_label_permanent_nature_of_location').text().trim()+' ';
                var stay_duration_from_label = self.$el.find('#employee_profile_label_permanent_duration_of_stay_from').text().trim()+' ';
                var stay_duration_to_label = self.$el.find('#employee_profile_label_permanent_duration_of_stay_to').text().trim()+' ';
                if(self.$el.find('#employee_permanent_address_street').val() != undefined && self.$el.find('#employee_permanent_address_street').val().length != 0){
                    address_line_1 = self.$el.find('#employee_permanent_address_street').val().trim();
                }
                if(self.$el.find('#employee_permanent_address_street2').val() != undefined && self.$el.find('#employee_permanent_address_street2').val().length != 0){
                    address_line_2 = ', '+self.$el.find('#employee_permanent_address_street2').val().trim();
                }
                if((self.$el.find('#employee_permanent_address_zipcode').val() != undefined && self.$el.find('#employee_permanent_address_zipcode').val().length != 0) || (self.$el.find('#employee_permanent_address_city').val() != undefined && self.$el.find('#employee_permanent_address_city').val().length != 0) || (self.$el.find('#employee_permanent_address_state_id').val()) || (self.$el.find('#employee_permanent_address_country_id').val())){
                    city = ', '+self.$el.find('#employee_permanent_address_city').val().trim();
                    state = ', '+self.$el.find('#employee_permanent_address_state_id').find('option:nth-child('+self.$el.find('#employee_permanent_address_state_id').find('option').length+')').text()
                    country = ', '+self.$el.find('#employee_permanent_address_country_id').find('option:nth-child('+self.$el.find('#employee_permanent_address_country_id').find('option').length+')').text()
                    zipcode = ', '+self.$el.find('#employee_permanent_address_zipcode').val().trim();
                }
                self.$el.find('p.employee_summary_permanent_addresss').text(address_line_1+address_line_2+city+state+country+zipcode)
                if(self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val() != undefined && self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val().length != 0){
                    if(self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val() == 'Others' && self.$el.find('#employee_permanent_nature_of_location_other').val() != ''){
                        if(self.$el.find('#employee_permanent_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_permanent_duration_of_stay_to').val().length != 0){
                            self.$el.find('p.employee_summary_permanent_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_permanent_nature_of_location_other').val()+')'+`<br/><strong>`+stay_duration_from_label+`</strong>`+self.$el.find('#employee_permanent_duration_of_stay_from').val()+' '+`<strong>`+stay_duration_to_label+`</strong>`+self.$el.find('#employee_permanent_duration_of_stay_to').val());
                        }
                        else{
                            self.$el.find('p.employee_summary_permanent_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_permanent_nature_of_location_other').val()+')');
                        }
                    }
                    else{
                        if(self.$el.find('#employee_permanent_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_permanent_duration_of_stay_to').val().length != 0){
                            self.$el.find('p.employee_summary_permanent_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val()+`<br/><strong>`+stay_duration_from_label+`</strong>`+self.$el.find('#employee_permanent_duration_of_stay_from').val()+' '+`<strong>`+stay_duration_to_label+`</strong>`+self.$el.find('#employee_permanent_duration_of_stay_to').val());
                        }
                        else{
                            self.$el.find('p.employee_summary_permanent_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val())
                        }
                    }
                }
                if(self.$el.find('#addressflexSwitchCheckChecked').prop('checked')){
                    var curr_nature_of_stay_label = self.$el.find('#employee_profile_label_current_nature_of_location').text().trim()+' ';
                    var curr_stay_duration_from_label = self.$el.find('#employee_profile_label_current_duration_of_stay_from').text().trim()+' ';
                    var curr_stay_duration_to_label = self.$el.find('#employee_profile_label_current_duration_of_stay_to').text().trim()+' ';
                    
                    self.$el.find('p.employee_summary_current_addresss').text(address_line_1+address_line_2+city+state+country+zipcode);
                    
                    if(self.$el.find('input[name=employee_current_nature_of_stay]:checked').val() != undefined && self.$el.find('input[name=employee_current_nature_of_stay]:checked').val().length != 0){
                        if(self.$el.find('input[name=employee_current_nature_of_stay]:checked').val() == 'Others' && self.$el.find('#employee_current_nature_of_location_other').val() != ''){
                            if(self.$el.find('#employee_current_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_current_duration_of_stay_to').val().length != 0){
                                self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+curr_nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_current_nature_of_location_other').val()+')'+`<br/><strong>`+curr_stay_duration_from_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_from').val()+' '+`<strong>`+curr_stay_duration_to_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_to').val());
                            }
                            else{
                                self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+curr_nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_current_nature_of_location_other').val()+')');
                            }
                        }
                        else{
                            if(self.$el.find('#employee_current_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_current_duration_of_stay_to').val().length != 0){
                                self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+curr_nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+`<br/><strong>`+curr_stay_duration_from_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_from').val()+' '+`<strong>`+curr_stay_duration_to_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_to').val());
                            }
                            else{
                                self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+curr_nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val())
                            }
                        }
                    }
                }
            }
            if($(event.currentTarget).hasClass('current_address') && !(self.$el.find('#addressflexSwitchCheckChecked').prop('checked'))){
                var address_line_1 = '';
                var address_line_2 = '';
                var city = '';
                var state = '';
                var country = ''; 
                var zipcode = '';
                var nature_of_stay_label = self.$el.find('#employee_profile_label_current_nature_of_location').text().trim()+' ';
                var stay_duration_from_label = self.$el.find('#employee_profile_label_current_duration_of_stay_from').text().trim()+' ';
                var stay_duration_to_label = self.$el.find('#employee_profile_label_current_duration_of_stay_to').text().trim()+' ';
                if(self.$el.find('#employee_current_address_street').val() != undefined && self.$el.find('#employee_current_address_street').val().length != 0){
                    address_line_1 = self.$el.find('#employee_current_address_street').val().trim();
                }
                if(self.$el.find('#employee_current_address_street2').val() != undefined && self.$el.find('#employee_current_address_street2').val().length != 0){
                    address_line_2 = ', '+self.$el.find('#employee_current_address_street2').val().trim();
                }
                if((self.$el.find('#employee_current_address_zipcode').val() != undefined && self.$el.find('#employee_current_address_zipcode').val().length != 0) || (self.$el.find('#employee_current_address_city').val() != undefined && self.$el.find('#employee_current_address_city').val().length != 0) || (self.$el.find('#employee_current_address_state_id').val()) || (self.$el.find('#employee_current_address_country_id').val())){
                    city = ', '+self.$el.find('#employee_current_address_city').val().trim();
                    state = ', '+self.$el.find('#employee_current_address_state_id').find('option:nth-child('+self.$el.find('#employee_current_address_state_id').find('option').length+')').text()
                    country = ', '+self.$el.find('#employee_current_address_country_id').find('option:nth-child('+self.$el.find('#employee_current_address_country_id').find('option').length+')').text()
                    zipcode = ', '+self.$el.find('#employee_current_address_zipcode').val().trim();
                }
                self.$el.find('p.employee_summary_current_addresss').text(address_line_1+address_line_2+city+state+country+zipcode)
                if(self.$el.find('input[name=employee_current_nature_of_stay]:checked').val() != undefined && self.$el.find('input[name=employee_current_nature_of_stay]:checked').val().length != 0){
                    if(self.$el.find('input[name=employee_current_nature_of_stay]:checked').val() == 'Others' && self.$el.find('#employee_current_nature_of_location_other').val() != ''){
                        if(self.$el.find('#employee_current_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_current_duration_of_stay_to').val().length != 0){
                            self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_current_nature_of_location_other').val()+')'+`<br/><strong>`+stay_duration_from_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_from').val()+' '+`<strong>`+stay_duration_to_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_to').val());
                        }
                        else{
                            self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+' ('+self.$el.find('#employee_current_nature_of_location_other').val()+')');
                        }
                    }
                    else{
                        if(self.$el.find('#employee_current_duration_of_stay_from').val().length != 0 || self.$el.find('#employee_current_duration_of_stay_to').val().length != 0){
                            self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val()+`<br/><strong>`+stay_duration_from_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_from').val()+' '+`<strong>`+stay_duration_to_label+`</strong>`+self.$el.find('#employee_current_duration_of_stay_to').val());
                        }
                        else{
                            self.$el.find('p.employee_summary_current_addresss').append(`<br/><strong>`+nature_of_stay_label+`</strong>`+self.$el.find('input[name=employee_current_nature_of_stay]:checked').val())
                        }
                    }
                }
            }
            }, 1000);
        },
        
        change_employee_profile_ifsc_code: function(event) {
            var self = this;
            if(self.$el.find('#employee_profile_ifsc_code').val() != ''){
            $.ajax({
                type: 'GET',
                url: "https://ifsc.razorpay.com/" + self.$el.find('#employee_profile_ifsc_code').val(),
                success: function(resultData) {
                    self.valid_ifsc = true;
                    var zipCodeRegex = /\d{6}/;
                    var final_address = '';
                    resultData['ADDRESS'] = resultData['ADDRESS'].trim(".");
                    self.$el.find('#employee_profile_bank_name').val(resultData['BANK']);
                    self.$el.find('#employee_profile_branch_name').val(resultData['BRANCH']);
                    self.$el.find('#ifsc_addr_data').attr('data_address', resultData['ADDRESS'].slice(0, -7)).attr('data_city', resultData['CITY']).attr('data_state', resultData['STATE'])
                    var zipcodegroup = zipCodeRegex.exec(resultData['ADDRESS'])
                    if(zipcodegroup)
                        var zipcode = zipcodegroup[0]
                    else
                        var zipcode = ''
                    var address = resultData['ADDRESS'].slice(0, -7) + ` ` + resultData['CITY'] + `, ` + resultData['STATE'];
                    /*if ($.isNumeric(resultData['ADDRESS'].slice(resultData['ADDRESS'].length - 6, resultData['ADDRESS'].length).trim())) {
                        self.$el.find('#ifsc_addr_data').attr('data_zipcode', resultData['ADDRESS'].slice(resultData['ADDRESS'].length - 6, resultData['ADDRESS'].length).trim())
                        address = address + `, ` + resultData['ADDRESS'].slice(resultData['ADDRESS'].length - 6, resultData['ADDRESS'].length).trim();
                    } else {
                        self.$el.find('#ifsc_addr_data').attr('data_zipcode', '')
                    }*/
                    self.$el.find('#employee_profile_branch_name_tooltip').attr('data-bs-original-title', address);
                    self.$el.find('#employee_profile_branch_name_tooltip').attr('aria-label', address);
                    if(resultData && resultData['STATE']){
                        rpc.query({
                            model: 'res.country.state',
                            method: 'search_read',
                            args: [
                                [
                                    ["name", "=ilike", resultData['STATE']]
                                ]
                            ],
                            fields: ['id', 'name','country_id']
                        }).then(function(result) {
                            if (result && result[0]) {
                                final_address = final_address.replace(result[0]['name'], '');
                                final_address = final_address.replace(result[0]['country_id'][1], '');
                                final_address = final_address.replace(zipcode, '');
                                final_address = final_address.replace(resultData['CITY'], '');
                                final_address = final_address.replace(resultData['STATE'], '');
                                var final_adddr_list = final_address.split(' ');
                                var final_address_data = '';
                                $.each(final_adddr_list, function(index, value) {
                                    if(value.replace(',','').replace('-','').trim() != ''){
                                    if(value.includes(','))
                                        final_address_data = final_address_data + ' ' + value.replace(',','') + ', ';
                                    else
                                        final_address_data = final_address_data + ' ' + value;}
                                });
                                self.$el.find('#employee_profile_bank_address').val(final_address_data.replace(/,\s*$/, ""));
                                var $newOption = $("<option selected='selected'></option>").val(result[0]['name']).text(result[0]['name']);
                                self.$el.find('#employee_profile_bank_state').append($newOption).trigger('change');
                                var $newOption = $("<option selected='selected'></option>").val(result[0]['country_id'][1]).text(result[0]['country_id'][1]);
                                self.$el.find('#employee_profile_bank_country').append($newOption).trigger('change');
                            }
                        });
                    }
                    self.$el.find('#employee_profile_branch_city').val(resultData['CITY']);
                    self.$el.find('#employee_profile_bank_zipcode').val(zipcode);
                },
                error: function(resultData) {
                    if(event.type != 'keyup'){
                        $.toast({
                            text: 'Enter Valid IFSC Code',
                            heading: "Warning",
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                    }
                    self.valid_ifsc = false;
                    self.$el.find('#employee_profile_branch_name_tooltip').attr('data-bs-original-title', '');
                    self.$el.find('#employee_profile_branch_name_tooltip').attr('aria-label', '');
                }
            });
            }
            else{
                self.valid_ifsc = true;
                self.$el.find('#employee_profile_bank_name').val('');
                self.$el.find('#employee_profile_branch_name').val('');
                self.$el.find('#ifsc_addr_data').attr('data_address','');
                self.$el.find('#ifsc_addr_data').attr('data_zipcode', '');
                self.$el.find('#employee_profile_branch_name_tooltip').attr('data-bs-original-title', '');
                self.$el.find('#employee_profile_branch_name_tooltip').attr('aria-label', '');
            }
        },
        
        employee_permanent_address_zipcode_change: function() {
            var self = this;
            if(self.$el.find('#employee_permanent_address_zipcode').val()){
            if (self.permanent_address_zipcode != self.$el.find('#employee_permanent_address_zipcode').val()) {
                self.permanent_address_zipcode = self.$el.find('#employee_permanent_address_zipcode').val()
                $.ajax({
                    type: 'POST',
                    url: "https://maps.googleapis.com/maps/api/geocode/json?address=" + self.$el.find('#employee_permanent_address_zipcode').val() + "&key=AIzaSyCHuFKgLi0e8J1nLhGlS_SKgBgZrJjeOpw",
                    success: function(resultData) {
                        if(resultData['results'].length>0){
                        resultData['results'][0]['address_components'].forEach((element) => {
                            if ($.inArray('locality', element['types']) === 0)
                                self.$el.find('#employee_permanent_address_city').val(element['long_name']);
                            if ($.inArray('country', element['types']) === 0)
                                rpc.query({
                                    model: 'res.country',
                                    method: 'search_read',
                                    args: [
                                        [
                                            ["name", "=", element['long_name']]
                                        ]
                                    ],
                                    fields: ['id', 'name']
                                }).then(function(result) {
                                    if (result && result[0]) {
                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
                                        self.$el.find('#employee_permanent_address_country_id').append($newOption).trigger('change');
                                    }
                                });
                            if ($.inArray('administrative_area_level_1', element['types']) === 0)
                                rpc.query({
                                    model: 'res.country.state',
                                    method: 'search_read',
                                    args: [
                                        [
                                            ["name", "=", element['long_name']]
                                        ]
                                    ],
                                    fields: ['id', 'name']
                                }).then(function(result) {
                                    if (result && result[0]) {
                                        var $newOption = $("<option selected='selected'></option>").val(result[0]['id']).text(result[0]['name']);
                                        self.$el.find('#employee_permanent_address_state_id').append($newOption).trigger('change');
                                    }
                                });
                            self.change_permanent_address();
                        });
                        }
                    },
                    error: function() {
                        console.log("Error in Geolocation API");
                    }
                });
            }
            }
            else{
                self.$el.find('#employee_permanent_address_city').val('');
                self.$el.find('#employee_permanent_address_state_id').val(null).trigger('change');
                self.$el.find('#employee_permanent_address_country_id').val(null).trigger('change');
                self.change_permanent_address();
            }
        },
        
        delete_employee_family_member: function(event) {
            var self = this;
            var deleted_relationship = '';
            var curr_event = $(event.currentTarget)
            if($(event.currentTarget).closest('tr').find('td i').hasClass('save_editable_employee_family_member')){
                deleted_relationship = $(event.currentTarget).closest('tr').find("td select#employee_family_member_relationship").val();
            }
            else{
                deleted_relationship = $(event.currentTarget).closest('tr').find("td:nth-child(3) label").text().trim();
            }
            var error_message = deleted_relationship != '' ? deleted_relationship : 'Current Row';
            swal({
                title: "Warning",
                  text: "Do you really want to Delete "+error_message+" From Family Members Information ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    curr_event.closest('.employee_family_member_table_body_row').remove();
                    self.deleted_option_employee_family_member_relationship(deleted_relationship)
                }
            });
        },

        save_editable_employee_family_member: function(e) {
            var self = this;
            var check_flag = true;
            var employee_family_members_first_name = $(e.currentTarget).closest('tr').find("td input#employee_family_member_first_name");
            var employee_family_members_last_name = $(e.currentTarget).closest('tr').find("td input#employee_family_member_last_name");
            var employee_family_members_relationship = $(e.currentTarget).closest('tr').find("td select#employee_family_member_relationship");
            var employee_family_members_date_of_birth = $(e.currentTarget).closest('tr').find("td input#employee_family_member_date_of_birth");
            var employee_family_members_age = $(e.currentTarget).closest('tr').find("td input#employee_family_member_age");
            var employee_family_members_contact_number = $(e.currentTarget).closest('tr').find("td input#employee_family_member_contact_number");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.save_editable_employee_family_member");
            if (employee_family_members_first_name.val() == ''){
                check_flag = false;
                employee_family_members_first_name.attr('style', 'border-color:red !important;');
            }
            else{
                if(!ValidatePersonName(employee_family_members_first_name.val())){
                    check_flag = false;
                    employee_family_members_first_name.attr('style', 'border-color:red !important;');
                }
                else{
                    employee_family_members_first_name.attr('style','width:100%;');
                }
            }
            if(employee_family_members_last_name.val() != ''){
                if(!ValidatePersonName(employee_family_members_last_name.val())){
                    check_flag = false;
                    employee_family_members_last_name.attr('style', 'border-color:red !important;');
                }
                else{
                    employee_family_members_last_name.attr('style','width:100%;');
                }
            }
            else{
                employee_family_members_last_name.attr('style','width:100%;');
            }
            if (employee_family_members_relationship.val() == '') {
                check_flag = false;
                employee_family_members_relationship.attr('style', 'border-color:red !important;');
            }
            else{
                employee_family_members_relationship.attr('style','width:100%;');
            }
            /*if (employee_family_members_contact_number.val() == '') {
                check_flag = false;
                employee_family_members_contact_number.attr('style', 'border-color:red !important;');
            }
            else{
                var check_number = $(e.currentTarget).closest('tr').find("td input#employee_family_member_contact_number").val().replace($(e.currentTarget).closest('tr').find("td input#employee_family_member_contact_number").attr('mobile_pattern_code'),'').trim().replace(' ','');
                if (check_number.length < 8) {
                    check_flag = false;
                    employee_family_members_contact_number.attr('style', 'border-color:red !important;');
                }
                else{
                    employee_family_members_contact_number.attr('style','width:100%;');
                }
            }*/
            if (check_flag == true) {
                $(e.currentTarget).closest('tr').find("td input#employee_family_member_emergency_contact").attr('disabled', true);
                employee_family_members_date_of_birth.closest('div').removeClass('form-floating');
                employee_family_members_date_of_birth.closest('div').find('.form-icon').remove();
                employee_family_members_first_name.replaceWith(`<label id="employee_family_member_first_name" style="text-transform: capitalize !important;">` + employee_family_members_first_name.val() + `</label>`)
                employee_family_members_last_name.replaceWith(`<label id="employee_family_member_last_name" style="text-transform: capitalize !important;">` + employee_family_members_last_name.val() + `</label>`)
                employee_family_members_relationship.replaceWith(`<label id="employee_family_member_relationship">` + employee_family_members_relationship.val() + `</label>`)
                employee_family_members_date_of_birth.replaceWith(`<label id="employee_family_member_dob">` + employee_family_members_date_of_birth.val() + `</label>`)
                employee_family_members_age.replaceWith(`<label id="employee_family_member_age">` + employee_family_members_age.val() + `</label>`)
                
                var employee_family_members_contact_number_val = employee_family_members_contact_number.val();
                var employee_family_members_contact_number_ele = employee_family_members_contact_number.closest('td');
                employee_family_members_contact_number_ele.find('div.family_member_contact_number_row').remove();
                employee_family_members_contact_number_ele.empty().append(`<label id="employee_family_member_contact_number">` +employee_family_members_contact_number_val + `</label>`)
                //employee_family_members_contact_number.replaceWith(`<label id="employee_family_member_contact_number">` + employee_family_members_contact_number.val() + `</label>`)
                
                fav_ele.addClass('fa-pencil-square-o');
                fav_ele.addClass('edit_employee_family_members');
                fav_ele.removeClass('fa-check');
                fav_ele.removeClass('save_editable_employee_family_member');
                self.change_family_members_data();
            }
        },
        
        change_family_members_data : function(event){
			var self = this;
			var data = [];
			if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
					if($(this).find('td i').hasClass('edit_employee_family_members')){
						if($(this).find("td label#employee_family_member_first_name").text().trim() != '' && $(this).find("td label#employee_family_member_relationship").text().trim() != ''){
							data.push({
								'first_name': $(this).find("td label#employee_family_member_first_name").text().trim(),
								'last_name': $(this).find("td label#employee_family_member_last_name").text().trim(),
								'relationship': $(this).find("td label#employee_family_member_relationship").text().trim(),
								'date_of_birth': $(this).find("td label#employee_family_member_dob").text().trim(),
								'contact_number': $(this).find("td label#employee_family_member_contact_number").text().trim(),
								'is_emergency_contact': $(this).find("td input#employee_family_member_emergency_contact").prop("checked"),
								})
						}
					}
                });
                //console.log('Data = ',data)
             }
             
             /*if(data.length > 0){
				self.$el.find('.employee_family_member_table_summary_body').empty().append(QWeb.render('add_employee_family_summary_detail',{'employee_family_members':data}));
			 }*/
		},

        edit_employee_family_members: function(e) {
            var self = this;
            var first_name = $(e.currentTarget).closest('tr').find("td:nth-child(1) label");
            var last_name = $(e.currentTarget).closest('tr').find("td:nth-child(2) label");
            var relationship = $(e.currentTarget).closest('tr').find("td:nth-child(3) label");
            var date_of_birth = $(e.currentTarget).closest('tr').find("td:nth-child(4) label");
            var age = $(e.currentTarget).closest('tr').find("td:nth-child(5) label");
            var contact_number = $(e.currentTarget).closest('tr').find("td:nth-child(6) label");
            //var is_emergency_contact = $(e.currentTarget).closest('tr').find("td:nth-child(6) label");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.edit_employee_family_members");
            first_name.replaceWith(`<input placeholder="First Name" class="form-control" type="text" value="` + first_name.text().trim() + `" id="employee_family_member_first_name" name="employee_family_members_first_name" style="text-transform: capitalize !important;" onblur="capitalizeFunction(event)" onkeypress="return capitalizeTheFirstLetterOfEachWord(event);" onpaste="return isCharacterPaste(event);"/>`);
            last_name.replaceWith(`<input placeholder="Last Name" class="form-control" type="text" value="` + last_name.text().trim() + `" id="employee_family_member_last_name" name="employee_family_member_last_name" style="text-transform: capitalize !important;" onblur="capitalizeFunction(event)" onkeypress="return capitalizeTheFirstLetterOfEachWord(event);" onpaste="return isCharacterPaste(event);"/>`);
            //relationship.replaceWith(`
            //<input placeholder="Relation" class="form-control" type="text" value="` + relationship.text().trim() + `" 
            //id="employee_family_member_relationship" name="employee_family_member_relationship"/>`);
            relationship.replaceWith(`<select placeholder="Relation" class="form-select" style="width: 100% !important;" id="employee_family_member_relationship" name="employee_family_member_relationship">
                    <option value="">Select</option>
                    <option value="Father" `+((relationship.text().trim()=='Father') ? `selected="selected"` : ``)+`>Father</option>
                    <option value="Mother" `+((relationship.text().trim()=='Mother') ? `selected="selected"` : ``)+`>Mother</option>
                    <option value="Guardian" `+((relationship.text().trim()=='Guardian') ? `selected="selected"` : ``)+`>Guardian</option>
                    <option value="Spouse" `+((relationship.text().trim()=='Spouse') ? `selected="selected"` : ``)+`>Spouse</option>
                    <option value="Son" `+((relationship.text().trim()=='Son') ? `selected="selected"` : ``)+`>Son</option>
                    <option value="Daughter" `+((relationship.text().trim()=='Daughter') ? `selected="selected"` : ``)+`>Daughter</option>
                </select>`);
            date_of_birth.closest('div').addClass('form-floating');
            date_of_birth.replaceWith(`<input placeholder="Date Of Birth" class="form-control date-picker pl-1" type="text" value="` + date_of_birth.text().trim() + `" id="employee_family_member_date_of_birth" name="employee_family_member_date_of_birth" style="height:38px !important;padding-top:0.825rem !important;"/><a class="form-icon pr-0" href="javascript:;" style="right:8px !important;top:0px !important;" tabindex="-1"><i class="evi-calender-alt-2" style="font-size:16px !important;"></i></a>`);
            /*contact_number.replaceWith(`<input placeholder="Contact Number" minlength="8" maxlength="12" class="form-control" type="text" value="` + contact_number.text().trim() + `" id="employee_family_member_contact_number" name="employee_family_member_contact_number" onkeypress='return isNumericKey(event);' onpaste="return isNumericPaste(event);"/>`);*/
            age.replaceWith(`<input type="text" id="employee_family_member_age" data-format="DD/MM/YYYY" class="form-control" placeholder="Age" value="` + age.text().trim() + `"autocomplete="off" onkeypress="return isNumericKey(event);" disabled="true">`)
            
            self.$el.find(".date-picker").each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                    endDate : new Date(),
                });
            });
            
            /*--------- Initiating Country Code Starts -------------*/
            var employee_family_block_card = contact_number.text().trim();
            var country_code = employee_family_block_card != '' || employee_family_block_card != undefined ? employee_family_block_card.split(' ') : ''
            var family_country_code = country_code && country_code.length > 1 && country_code[0] != '' ? country_code[0] : '+91' ; 
            console.log(contact_number.text().trim().length)
            var contact_number_txt = contact_number && contact_number.text().trim().length > 4 ? contact_number.text().trim() : family_country_code+' ';
            contact_number.replaceWith(`<div class="d-flex family_member_contact_number_row">
                    <div class="col-md-1 pl-0">
                        <input type="tel" class="form-control employee_family_member_country_code" id="employee_family_member_countryCode" style="width:11%;height:38px !important;padding-left: 38px !important;"/>
                    </div>
                    <div class="col-md-11 pr-0 employee_family_member_contact_number_div">
                        <input type="text" minlength="8" maxlength="15" value="` + contact_number_txt + `" placeholder="Mobile" editCountryCode="true" style="padding-left: 0.3rem;" id="employee_family_member_contact_number" name="employee_family_member_contact_number" class="form-control" autocomplete="off" follow_pattern_code="true" mobile_pattern_code="`+family_country_code+`" onkeydown="return preventEditCountryCode(event);" onkeypress='return isNumericKey(event);' onpaste="return isNumericPaste(event);" ondrop="return false;"/>
                    </div>
                </div>`)
                
            var current_ele = $(e.currentTarget).closest('tr');
            var rowIndex = parseInt($(e.currentTarget).closest('tr').index())+1;
            self.$el.find("table#employee_family_member_table tr:nth-child("+rowIndex+") .employee_family_member_country_code").val(family_country_code);
            //Initiating Mobile Country Code Initiated
            if(current_ele.find('.employee_family_member_country_code').length != 0){
                var sslc_mobile_country_code_ip = document.querySelector("table#employee_family_member_table tr:nth-child("+rowIndex+") .employee_family_member_country_code");
                intlTelInput(sslc_mobile_country_code_ip, {
                    preferredCountries: ["in","us" ],
                });
            }
            var maxLength = parseInt(self.$el.find('.employee_family_member_country_code').attr('placeholder').replaceAll(' ','').trim().length)+parseInt((family_country_code).length)+1
            self.$el.find("table#employee_family_member_table tr:nth-child("+rowIndex+") .employee_family_member_country_code").attr('maxlength',maxLength)
            
            /*----- Initiating Country Code Ends -------------------*/  
            
            $(e.currentTarget).closest('tr').find("td input#employee_family_member_emergency_contact").attr('disabled', false);
            fav_ele.removeClass('edit_employee_family_members');
            fav_ele.removeClass('fa-pencil-square-o');
            fav_ele.addClass('fa-check');
            fav_ele.addClass('save_editable_employee_family_member');
            //self.change_employee_family_member_relationship($('select#employee_family_member_relationship.form-select'));
            self.change_options_on_edit_employee_family_member_relationship($(e.currentTarget).closest('tr'));
        },
        
        add_employee_family_member: function() {
            var self = this;
            var rowIndex = parseInt(self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length)+1;
            self.family_member_country_code = '+91';
            var selected_relationship = self.get_employee_family_relationship_options();
            self.$el.find('.employee_family_member_table_body').append(QWeb.render('add_employee_family_detail'));
            var last_row_ele = self.$el.find("table#employee_family_member_table  tr:last");
            last_row_ele.find("#employee_family_member_first_name").focus();
            if(selected_relationship.length > 0){
                for(var index=0; index < selected_relationship.length ; index ++){
                    if(self.no_duplicate_relationship.includes(selected_relationship[index]) && last_row_ele.find('td i').hasClass('save_editable_employee_family_member')){
                        last_row_ele.find("#employee_family_member_relationship >option[value='"+ selected_relationship[index]+"']").remove();
                    }
                }
            }
            self.$el.find('.employee_family_member_table_body').find('tr.employee_family_member_table_body_row .date-picker').each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    maxViewMode: 'years',
                    //todayBtn: "linked",
                    //endDate : new Date(),
                    endDate: new Date(new Date().setDate(new Date().getDate() - 1)) //new Date(), //new Date().setFullYear(new Date().getFullYear() - 18)
                });
            });
            self.$el.find('.employee_family_member_country_code').val(self.family_member_country_code);
            //self.$el.find('#employee_family_member_contact_number').val(self.family_member_country_code+' ');
            self.$el.find("table#employee_family_member_table tr:nth-child("+rowIndex+") #employee_family_member_contact_number").val(self.family_member_country_code+' ');
            self.$el.find("table#employee_family_member_table tr:nth-child("+rowIndex+") #employee_family_member_contact_number").attr('createCountryCode',true);
            if(self.$el.find('.employee_family_member_country_code').length != 0){
                var employee_family_member_mobile_country_code_ip = document.querySelector("table#employee_family_member_table tr:nth-child("+rowIndex+") .employee_family_member_country_code");
                intlTelInput(employee_family_member_mobile_country_code_ip, {
                    preferredCountries: ["in","us" ],
                });
            }
            
            self.remove_spouse_option_for_single_widow_maritatus_status();
        },
        
        refresh_salary_structure_password: function(event){
            var self = this;
            rpc.query({
                model: 'employee.increment.letter.data',//'employee.salary.structure',
                method: 'get_employee_salary_details',//'get_employee_salary_structure_details',
                args: [{'employee_id': self.EmployeeProfileId,'is_authentication_required':false}],
            }).then(function(result) {
                self.render_salary_structure_details(event,result);
            });
        },
        
        validate_salary_structure_password: function(event){
			var self = this;
			var userPassword = self.$el.find('#salaryStructurePassword').val();
            if(userPassword){
                userPassword = encodeURI(userPassword);
                userPassword = btoa(userPassword);
                self.$el.find('#salaryStructurePassword').removeClass('border-danger');
                rpc.query({
                    model: 'employee.increment.letter.data',//'employee.salary.structure',
                    method: 'get_employee_salary_details',//'get_employee_salary_structure_details',
                    args: [{'password': userPassword, 'employee_id': self.EmployeeProfileId,'is_authentication_required':true}],
                }).then(function(result) {
                    self.render_salary_structure_details(event,result);
                });
            } else {
                self.$el.find('#salaryStructurePassword').addClass('border-danger');
            }
		},
		
		show_salary_structure_employee_view : function(event){
			var self = this;
			rpc.query({
                    model: 'employee.increment.letter.data',//'employee.salary.structure',
                    method: 'get_employee_salary_details',//'get_employee_salary_structure_details',
                    args: [{'password': '', 'employee_id': self.EmployeeProfileId,'is_authentication_required':false}],
                }).then(function(result) {
					self.show_employee_view = $(event.currentTarget).prop('checked') ? true : false ;
                    self.render_salary_structure_details(event,result);
                });
		},
		
		click_refreshForm16Password: function(event) {
            var self = this;
                self.$el.find('#form16Password').removeClass('border-danger');
                rpc.query({
                    model: 'employee.form16.details',
                    method: 'get_employee_form16_data',
                    args: [{'employee_id': self.EmployeeProfileId, 'is_authentication_required': false}],
                }).then(function(result) {
                    self.render_form16_details(event, result);
                });
        },
        
        click_validateForm16Password: function(event) {
            var self = this;
            var userPassword = self.$el.find('#form16Password').val();
            userPassword = encodeURI(userPassword);
            userPassword = btoa(userPassword);
            if(userPassword){
                self.$el.find('#form16Password').removeClass('border-danger');
                rpc.query({
                    model: 'employee.form16.details',
                    method: 'get_employee_form16_data',
                    args: [{'password': userPassword, 'employee_id': self.EmployeeProfileId, 'is_authentication_required': true}],
                }).then(function(result) {
                    self.render_form16_details(event, result);
                });
            } else {
                self.$el.find('#form16Password').addClass('border-danger');
            }
        },
        
        click_validatePayslipPassword: function(event) {
            var self = this;
            var userPassword = self.$el.find('#payslipPassword').val();
            userPassword = encodeURI(userPassword);
            userPassword = btoa(userPassword);
            if(userPassword){
                self.$el.find('#payslipPassword').removeClass('border-danger');
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'get_employee_payslip_data',
                    args: [{'password': userPassword, 'employee_id': self.EmployeeProfileId}],
                }).then(function(result) {
                    self.render_payslip_details(event, result);
                });
            } else {
                self.$el.find('#payslipPassword').addClass('border-danger');
            }
        },

        click_validateAppraisalPassword: function(event) {
            var self = this;
            var userPassword = self.$el.find('#appraisalPassword').val();
            userPassword = encodeURI(userPassword);
            userPassword = btoa(userPassword);
            if(userPassword){
                self.$el.find('#appraisalPassword').removeClass('border-danger');
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'get_employee_appraisal_data',
                    args: [{'password': userPassword, 'employee_id': self.EmployeeProfileId}],
                }).then(function(result) {
                    self.render_appraisal_details(event, result);
                });
            } else {
                self.$el.find('#appraisalPassword').addClass('border-danger');
            }
        },

        save_salary_structure: function(event) {
			var self = this;
            var currentBlockELement = $(event.currentTarget).parents('.salary_structure_block_card_header')
            var save_salary_structure_data = {};
            var save_salary_components_data = [];
            var return_data = {};
            var error_message = '';
            var validate_salary_structure_data = [];
            var salary_structure_notes = [];
            save_salary_structure_data['id'] = currentBlockELement.find('input#employee_salary_structure_id').val();
            save_salary_structure_data['employee_id'] = self.EmployeeProfileId;
            save_salary_structure_data['effective_date'] = currentBlockELement.find('input#employeeSalaryStructureEffectiveDate').val();
            save_salary_structure_data['active'] = currentBlockELement.find('input#isactiveSalaryflexSwitchChecked').prop('checked');
            if(currentBlockELement.find('ul.employee_salary_structure_notes').length > 0){
				currentBlockELement.find('ul.employee_salary_structure_notes').find('li').each(function(){
					salary_structure_notes.push({'class':$(this).attr('class'),
												'value': $(this).text().trim()})
				})
			}
            save_salary_structure_data['notice'] = salary_structure_notes
            self.$el.find(".save_editable_employee_salary_structure").click();
            if (currentBlockELement.find("table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row").length > 0) {
                currentBlockELement.find('table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row').each(function() {
					var salary_structure_detail_dict = {};
                    salary_structure_detail_dict['payslip_component'] = [$(this).find('td label.salaryComponents').attr('employee_salary_component_id'),$(this).find('td label.salaryComponents').text().trim()];
                    salary_structure_detail_dict['type_of_salary_credited'] = $(this).find('td label#employee_salary_credit_type').text().trim();
                    salary_structure_detail_dict['amount'] = $(this).find('td label#employee_salary_amount').text().trim().replace(/,/g,'');
                    save_salary_components_data.push(salary_structure_detail_dict);
				});
            }
            save_salary_structure_data['increment_component_data'] = save_salary_components_data;
            var salary_structure_block_exists = self.$el.find('.employee_salary_structure_table_body_row') && self.$el.find('.employee_salary_structure_table_body_row').length != 0
            if(salary_structure_block_exists != false){
				rpc.query({
                    model: 'employee.increment.letter.data', 
                    method: 'save_employee_salary_data', 
                    args:[save_salary_structure_data],
                }).then(function(result){
					if(result){
						self.$el.find('#show_employee_view').trigger('change');
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
					}
				});
            }
            else{
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;">'+"Please Add atleast one row in current block to save "+'</div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
            }
		},
        
        save_salary_structure_old: function(event) {
            var self = this;
            var currentBlockELement = $(event.currentTarget).parents('.salary_structure_block_card_header')
            var save_salary_structure_data = {};
            var save_salary_components_data = [];
            var return_data = {};
            var error_message = '';
            var validate_salary_structure_data = [];
            var salary_structure_notes = [];
            save_salary_structure_data['id'] = currentBlockELement.find('input#employee_salary_structure_id').val();
            save_salary_structure_data['employee_id'] = self.EmployeeProfileId;
            save_salary_structure_data['effective_date'] = currentBlockELement.find('input#employeeSalaryStructureEffectiveDate').val();
            save_salary_structure_data['active'] = currentBlockELement.find('input#isactiveSalaryflexSwitchChecked').prop('checked');
            //save_salary_structure_data['additional_notes'] = currentBlockELement.find('textarea#employee_salary_structure_additional_notes').val().trim();
            if(currentBlockELement.find('ul.employee_salary_structure_notes').length > 0){
				currentBlockELement.find('ul.employee_salary_structure_notes').find('li').each(function(){
					salary_structure_notes.push({'class':$(this).attr('class'),
												'value': $(this).text().trim()})
				})
			}
            save_salary_structure_data['additional_notes'] = salary_structure_notes
            self.$el.find(".save_editable_employee_salary_structure").click();
            if (currentBlockELement.find("table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row").length > 0) {
                currentBlockELement.find('table#employee_salary_structure_tree_view_table  tr.employee_salary_structure_table_body_row').each(function() {
					var salary_structure_detail_dict = {};
                    salary_structure_detail_dict['payslip_component'] = [$(this).find('td label.salaryComponents').attr('employee_salary_component_id'),$(this).find('td label.salaryComponents').text().trim()];
                    salary_structure_detail_dict['type_of_salary_credited'] = $(this).find('td label#employee_salary_credit_type').text().trim();
                    salary_structure_detail_dict['amount'] = $(this).find('td label#employee_salary_amount').text().trim();
                    /*if(salary_structure_detail_dict['payslip_component'] && salary_structure_detail_dict['type_of_salary_credited'] && salary_structure_detail_dict['amount']){
                        save_salary_components_data.push(salary_structure_detail_dict);
                    }
                    else{
						validate_salary_structure_data.push('error')
					}*/
					save_salary_components_data.push(salary_structure_detail_dict);
				});
            }
            save_salary_structure_data['salary_structure_details'] = save_salary_components_data;
            var salary_structure_block_exists = self.$el.find('.employee_salary_structure_table_body_row') && self.$el.find('.employee_salary_structure_table_body_row').length != 0
            if(salary_structure_block_exists != false){
				rpc.query({
                    model: 'employee.salary.structure', 
                    method: 'save_employee_salary_structure', 
                    args:[save_salary_structure_data],
                }).then(function(result){
					if(result){
						self.$el.find('#show_employee_view').trigger('change');
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
					}
				});
            }
            else{
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;">'+"Please Add atleast one row in current block to save "+'</div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
            }
        },
        
        change_employee_salary_payslip_component : function(e){
			var self = this;
			var rowIndex = $(e.currentTarget).closest('tr').index()+1;
			var employee_salary_component = $(e.currentTarget).closest('tr').find("td select.salaryComponents");
			var is_existing_notes = [];
			rpc.query({
                    model: 'increment.letter.components', 
                    method: 'get_of_type_salary_credited', 
                    args:[employee_salary_component.val()],
                }).then(function(result){
				if(result)
					$(e.currentTarget).closest('tr').find("td select#employee_salary_credit_type").val(result['payment_type'])
					if(result['notes']){
						var notes_class_name = result['name'].toLowerCase().replaceAll(' ','_')
						if(self.$el.find('ul.employee_salary_structure_notes').length > 0){
							self.$el.find('ul.employee_salary_structure_notes').find('li').each(function(){
								if($(this).hasClass(notes_class_name+'_notes')){
									is_existing_notes.push(true);
								}
							});
						}
						self.$el.find(`ul.employee_salary_structure_notes li:nth-child(`+parseInt(rowIndex)+`)`).remove();
						if(is_existing_notes.length == 0){
							self.$el.find('ul.employee_salary_structure_notes').append(`<li class="`+notes_class_name+`_notes">`+result['notes']+`</li>`)
						}
					}
					else{
						self.$el.find(`ul.employee_salary_structure_notes li:nth-child(`+parseInt(rowIndex)+`)`).remove();
					}
			});
		},
        
        edit_employee_salary_structure : function(e){
			var self = this;
			var employee_salary_component = $(e.currentTarget).closest('tr').find("td:nth-child(1) label");
            var employee_salary_credit_type = $(e.currentTarget).closest('tr').find("td:nth-child(2) label");
            var employee_salary_amount = $(e.currentTarget).closest('tr').find("td:nth-child(3) label");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.edit_employee_salary_structure");
            var employee_salary_component_ele_id = employee_salary_component.attr('dpd_id');
            var employee_salary_component_text = employee_salary_component.text().trim();
            var employee_salary_component_id = employee_salary_component.attr('employee_salary_component_id');
            employee_salary_component.replaceWith(`<select class="form-select select-search salaryComponents" id="`+employee_salary_component_ele_id+`"></select>`);
            /*self.$el.find('.employee_salary_structure_table_body').find('tr.employee_salary_structure_table_body_row .salaryComponents').each(function() {
				self.dpd_load(self.data);
			});*/
			self.dpds.push({
                'model': 'increment.letter.components',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#'+employee_salary_component_ele_id,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
			var $option = $("<option selected></option>").val(parseInt(employee_salary_component_id)).text(employee_salary_component_text);
			$(e.currentTarget).closest('tr').find('#'+employee_salary_component_ele_id).append($option).trigger('change');
            employee_salary_credit_type.replaceWith(`<select placeholder="Type of Salary Credit" class="form-select" style="width: 100% !important;" id="employee_salary_credit_type" name="employee_salary_credit_type" disabled="disabled">
                    <option value="">Select</option>
                    <option value="Monthly" `+((employee_salary_credit_type.text().trim()=='Monthly') ? `selected="selected"` : ``)+`>Monthly</option>
                    <option value="Quarterly" `+((employee_salary_credit_type.text().trim()=='Quarterly') ? `selected="selected"` : ``)+`>Quarterly</option>
                    <option value="Half Yearly" `+((employee_salary_credit_type.text().trim()=='Half Yearly') ? `selected="selected"` : ``)+`>Half Yearly</option>
                    <option value="Yearly" `+((employee_salary_credit_type.text().trim()=='Yearly') ? `selected="selected"` : ``)+`>Yearly</option>
                </select>`);
            employee_salary_amount.replaceWith(`<input type="text" style="text-align:right;" id="employee_salary_amount" class="form-control" placeholder="Salary Amonunt" autocomplete="off" onkeypress="return isNumericKey(event);" value="` + employee_salary_amount.text().trim().replace(/,/g,'') + `"/>`)
            fav_ele.removeClass('edit_employee_salary_structure');
            fav_ele.removeClass('fa-pencil-square-o');
            fav_ele.addClass('fa-check');
            fav_ele.addClass('save_editable_employee_salary_structure');
		},
        
        save_editable_employee_salary_structure : function(e) {
            var self = this;
            var check_flag = true;
            var employee_salary_component = $(e.currentTarget).closest('tr').find("td select.salaryComponents");
            var employee_salary_credit_type = $(e.currentTarget).closest('tr').find("td select#employee_salary_credit_type");
            var employee_salary_amount = $(e.currentTarget).closest('tr').find("td input#employee_salary_amount");
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.save_editable_employee_salary_structure");
            if (employee_salary_component.val() == ''){
                check_flag = false;
                employee_salary_component.attr('style', 'border-color:red !important;');
            }
            else{
                employee_salary_component.attr('style','width:100%;');
            }
            if(employee_salary_credit_type.val() == ''){
				check_flag = false;
                employee_salary_credit_type.attr('style', 'border-color:red !important;');
            }
            else{
                employee_salary_credit_type.attr('style','width:100%;');
            }
            if (employee_salary_amount.val() == '') {
                check_flag = false;
                employee_salary_amount.attr('style', 'border-color:red !important;');
            }
            else{
                employee_salary_amount.attr('style','width:100%;');
            }
            if (check_flag == true) {
				var employee_salary_component_val = $(e.currentTarget).closest('tr').find("td select.salaryComponents :selected").text()
                var employee_salary_component_ele = employee_salary_component.closest('td');
                employee_salary_component_ele.find('select#salary_components').remove();
                employee_salary_component_ele.empty().append(`<label class="salaryComponents" id="employee_salary_components" dpd_id="`+employee_salary_component.attr('id')+`" employee_salary_component_id="`+employee_salary_component.val()+`">` + employee_salary_component_val + `</label>`)
                employee_salary_credit_type.replaceWith(`<label id="employee_salary_credit_type">` + employee_salary_credit_type.val() + `</label>`)
                employee_salary_amount.replaceWith(`<label id="employee_salary_amount" style="float:right;">` + employee_salary_amount.val().toLocaleString('en-IN', {minimumFractionDigits: 2}) + `</label>`)
                
                fav_ele.addClass('fa-pencil-square-o');
                fav_ele.addClass('edit_employee_salary_structure');
                fav_ele.removeClass('fa-check');
                fav_ele.removeClass('save_editable_employee_salary_structure');
            }
            if(self.show_employee_view){
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        monthly_total += parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))
                });
                self.$el.find(".employee_salary_structure_table_body").append(`<tr><td><label>Net Total</label></td><td><label style="float:right;">`+monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td><td><label style="float:right;">`+yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td></tr>`);
            }
            else{
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if($(this).find("td:eq(1) label").text().trim() != 'Monthly')
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if($(this).find("td:eq(1) label").text().trim() == 'Monthly')
                        {monthly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                        yearly_total += ((parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,'')))*12)}
                });
                self.$el.find('.salary_structure_total_monthly').text(monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
                self.$el.find('.salary_structure_total_yearly').text(yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
            }
        },
        
        delete_employee_salary_structure : function(event){
			var self = this;
			var curr_event = $(event.currentTarget)
			var payslip_component = '';
			if($(event.currentTarget).closest('tr').find('td i').hasClass('save_editable_employee_salary_structure')){
                payslip_component = $(event.currentTarget).closest('tr').find("td select.salaryComponents :selected").text()
            }
            else{
                payslip_component = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim()
            }
			//var payslip_component = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim()
			swal({
                title: "Warning",
                  text: "Do you really want to Delete current row From Salary Structure Details ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    curr_event.closest('.employee_salary_structure_table_body_row').remove();
                    self.$el.find('ul.employee_salary_structure_notes li.'+payslip_component.toLowerCase().replaceAll(' ','_')+'_notes').remove();
                }
            });
		},
        
        add_salary_structure_detail_row : function(event) {
			//This funtion would add a new row for salary components
			var self = this;
			var rowId = Math.floor(Math.random() * 26) + Date.now()
			var currentTableBody = $(event.currentTarget).parents('.salary_structure_block_card_header').find('.employee_salary_structure_table_body');
			currentTableBody.append(QWeb.render('add_employee_salary_structure_detail',{rowId : rowId}));
			/*$('.employee_salary_structure_table_body').find('tr.employee_salary_structure_table_body_row .salaryComponents').each(function() {
				self.dpd_load(self.data);				
			});*/
			self.dpds.push({
                'model': 'increment.letter.components',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#salary_components'+ rowId,
                'event': ['keyup'],
                'sorting_field': ["id"],
            });
            self.dpd_load(self.data);
		},
        
        /*add_salary_structure_details_bock : function(event){
			//This function would add a new block for salary structure
			var self = this;
			self.$el.find('.salaryStructureBlock').append(QWeb.render("employee_salary_structure_details_template", {data:[],session: session}));
			self.$el.find('.salary_structure_block_card .date-picker').each(function(){
				$(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                    //endDate : new Date(),
                });
			});
		},*/
        
        render_salary_structure_details: function(event, data){
            var self = this;
            if (data && data['increment_component_data']){
                data['increment_component_data'].forEach(function(item) {
                    var item_amount = item['amount'];
                    if(item['type_of_salary_credited'] == 'Monthly'){
                        var item_yearly_amount = item['amount']*12;
                        var thousand_sep_yearly_amount = parseFloat(item_yearly_amount).toLocaleString('en-IN', {minimumFractionDigits: 2})
                        item['yearly_amount'] = thousand_sep_yearly_amount
                    }
                    var thousand_sep_amount = parseFloat(item_amount).toLocaleString('en-IN', {minimumFractionDigits: 2})
                     item['amount'] = thousand_sep_amount
                });
            }
            //self.$el.find(".salaryStructureDetailsSection").empty().append(QWeb.render("employee_salary_structure_details_block_template", {salary_structure_details: data,session: session,show_employee_view : self.show_employee_view}));
            self.$el.find('.salaryStructureDetailsSection').empty().append(QWeb.render("employee_salary_structure_details_template", {data:data,session: session,show_employee_view : self.show_employee_view}));
            if(!(data && data['effective_date']))
            	self.$el.find('#employeeSalaryStructureEffectiveDate').val(self.data['date_of_joining'])
            if(session.is_admin == false){
                self.show_employee_view = true;
            }
            else{
                self.$el.find("#show_employee_view").prop('checked',self.show_employee_view);
            }
            if(self.show_employee_view){
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if(!isNaN(parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))))
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if(!isNaN(parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))))
                        monthly_total += parseFloat($(this).find("td:eq(1) label").text().trim().replace(/,/g,''))
                });
                self.$el.find(".employee_salary_structure_table_body").append(`<tr><td><label>Net Total</label></td><td><label style="float:right;">`+ monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td><td><label style="float:right;">`+yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2})+`</label></td></tr>`);
            }
            else{
                var monthly_total = 0.0
                var yearly_total = 0.0
                self.$el.find(".employee_salary_structure_table_body tr").each(function(){
                    if($(this).find("td:eq(1) label").text().trim() != 'Monthly')
                        yearly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                    if($(this).find("td:eq(1) label").text().trim() == 'Monthly')
                        {monthly_total += parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,''))
                        yearly_total += ((parseFloat($(this).find("td:eq(2) label").text().trim().replace(/,/g,'')))*12)}
                });
                self.$el.find('.salary_structure_total_monthly').text(monthly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
                self.$el.find('.salary_structure_total_yearly').text(yearly_total.toLocaleString('en-IN', {minimumFractionDigits: 2}));
            }
            self.$el.find('.salary_structure_block_card .date-picker').each(function(){
				$(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                    //endDate : new Date(),
                });
			});
        },
        
        change_employee_supporting_document : function(event,ipfiles=[]){
			var self = this;
			$(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').show();
            $(event.currentTarget).parents('.employee_supporting_documents_div').find(".employee_supporting_documents_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employee_supporting_documents_div').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
				$.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(pdf|jpg|jpeg|png|doc|docx|zip|jar|7z)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.supporting_document_file_limit) {
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employeeSupportingDocumentsDocRows').show();
            					$(event.currentTarget).parents('.employee_supporting_documents_div').find(".employee_supporting_documents_warning").removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = formatBytes(files[i].size,2)//((files[i].size/1000)/1000).toFixed(2);
                                data['file'] =  upload.target.result.split(',')[1];
                                data['model'] = 'employee.supporting.documents';
                                //data['file_data_type'] = 'signed_offer_letter'
                                //$(event.currentTarget).parents('.employee_supporting_documents_div').find('#employee_supporting_documents_label').text(data['file_name']);
                                //console.log("data", data)
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employeeSupportingDocumentsDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
                                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
                    }
                });
			}
			else{
                $(event.currentTarget).parents('.employee_supporting_documents_div').find('.employee_supporting_documents_warning').addClass("text-danger");
            }
		},
		
		click_download_supporting_document: function(event){
            var self = this;
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_employee_supporting_document_data?id='+parseInt($(event.currentTarget).attr('id')), 
                'nodestroy': true, 
                'target': 'current',
                //'form16_ids': ids,
            });
        },
		
		save_supporting_documents : function(event){
			var self = this;
            var currentBlockELement = $(event.currentTarget).parents('.salary_structure_block_card_header')
            var supporting_documents_data = [];
            var error_message = '';
            var validate_supporting_documents_data = [];
           	self.$el.find(".save_editable_employee_supporting_document").click();
			if (self.$el.find("table#supporting_documents_tree_view_table  tr.employee_supporting_documents_table_body_row").length > 0) {
                self.$el.find('table#supporting_documents_tree_view_table  tr.employee_supporting_documents_table_body_row').each(function() {
                    var supporting_document_dict = {};
                    supporting_document_dict['id'] = $(this).find('td input#employee_supporting_document_id').val();
                    supporting_document_dict['employee_id'] = parseInt(self.EmployeeProfileId);
                    supporting_document_dict['document_type_id'] = parseInt($(this).find('td label#document_type').attr('employee_document_type_id'));
                    supporting_document_dict['document_file'] = $(this).find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('data');
                    supporting_document_dict['document_file_name'] = $(this).find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('file_name');
                    supporting_documents_data.push(supporting_document_dict)
				});
            }
            if(supporting_documents_data.length == 0){
				supporting_documents_data.push({'clear_data':true,'employee_id':parseInt(self.EmployeeProfileId)})
			} 
			//var supporting_documents_block_exists = self.$el.find('.employee_supporting_documents_table_body_row') && self.$el.find('.employee_supporting_documents_table_body_row').length != 0
            if(validate_supporting_documents_data.length == 0){ //supporting_documents_block_exists != false && 
				rpc.query({
                    model: 'employee.supporting.documents', 
                    method: 'save_supporting_document_data', 
                    args:[supporting_documents_data],
                }).then(function(result){
					if(result['status']){
						$.toast({
                            heading: 'Success',
                            text: 'Saved Successfully',
                            showHideTransition: 'slide',
                            icon: 'success',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
                        self.render_supporting_documents();
					}
					else{
						$.toast({
                            heading: 'Warning',
                            text: result['error_message'],
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right', 
                            loader: true,  
                            stack : 1,
                            hideAfter : 5000, 
                            loaderBg: '#FFB91D'  
                        });
					}
				});
            }
            else{
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;">'+"Please Add atleast one row to Save "+'</div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    hideAfter : 5000, 
                    stack : 1,
                    loaderBg: '#FFB91D'  
                });
            }
		},
		
		edit_employee_supporting_document : function(e){
			var self = this;
			var employee_document_type = $(e.currentTarget).closest('tr').find("td:nth-child(1) label");
			var fav_ele = $(e.currentTarget).closest('tr').find("td i.edit_employee_supporting_document");
            var employee_document_type_ele_id = employee_document_type.attr('dpd_id');
            var employee_document_type_text = employee_document_type.text().trim();
            var employee_document_type_id = employee_document_type.attr('employee_document_type_id');
            employee_document_type.replaceWith(`<select class="form-select select-search documentType" id="`+employee_document_type_ele_id+`"></select>`);
            self.dpds.push({
                'model': 'document.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#'+employee_document_type_ele_id,
                'event': ['keyup'],
                'sorting_field': ["id"],
                'dependent_value2': 'is_employee'
            });
            self.dpd_load(self.data);
			var $option = $("<option selected></option>").val(parseInt(employee_document_type_id)).text(employee_document_type_text);
			$(e.currentTarget).closest('tr').find('#'+employee_document_type_ele_id).append($option).trigger('change');
			$(e.currentTarget).closest('tr').find('td div.uploadDocGroup').show();
			fav_ele.removeClass('edit_employee_supporting_document');
            fav_ele.removeClass('fa-pencil-square-o');
            fav_ele.addClass('fa-check');
            fav_ele.addClass('save_editable_employee_supporting_document');
		},
		
		save_editable_employee_supporting_document : function(e){
			var self = this;
            var check_flag = true;
            var employee_document_type = $(e.currentTarget).closest('tr').find("td select.documentType");
            var employee_document = $(e.currentTarget).closest('tr').find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('data');
            var employee_document_name = $(e.currentTarget).closest('tr').find('td .employeeSupportingDocumentsDocRows .DocContent_doc').attr('file_name');
            var fav_ele = $(e.currentTarget).closest('tr').find("td i.save_editable_employee_supporting_document");
			
			if (employee_document_type.val() == ''){
                check_flag = false;
                $(e.currentTarget).closest('tr').find('div.documentTypeSelect span.select9-selection').attr('style', 'border-color:red !important;');
            }
            else{
                $(e.currentTarget).closest('tr').find('div.documentTypeSelect span.select9-selection').attr('style','width:100%;');
            }
            if(employee_document_name === undefined){
				check_flag = false;
				$(e.currentTarget).closest('tr').find("td div.employee_supporting_documents_div #employee_supporting_documents_label").attr('style', 'border-color:red !important;');
			}
			else{
				$(e.currentTarget).closest('tr').find('td div.employee_supporting_documents_div #employee_supporting_documents_label').attr('style','width:100%;');
			}
			if (check_flag == true) {
				var employee_document_type_val = $(e.currentTarget).closest('tr').find("td select.documentType :selected").text()
                var employee_document_type_ele = employee_document_type.closest('td');
                employee_document_type_ele.find('select.documentType').remove();
                employee_document_type_ele.empty().append(`<input type="hidden" id="employee_supporting_document_id" name="employee_supporting_document_id" value=""/><label class="documentType" id="document_type" dpd_id="`+employee_document_type.attr('id')+`" employee_document_type_id="`+employee_document_type.val()+`">` + employee_document_type_val + `</label>`)
                //employee_salary_credit_type.replaceWith(`<label id="employee_salary_credit_type">` + employee_salary_credit_type.val() + `</label>`)
                //employee_salary_amount.replaceWith(`<label id="employee_salary_amount" style="float:right;">` + employee_salary_amount.val() + `</label>`)
                $(e.currentTarget).closest('tr').find('td div.uploadDocGroup').hide();
                fav_ele.addClass('fa-pencil-square-o');
                fav_ele.addClass('edit_employee_supporting_document');
                fav_ele.removeClass('fa-check');
                fav_ele.removeClass('save_editable_employee_supporting_document');
            }
		},
        
        change_employee_supporting_document_type : function(event){
			var self = this;
			var document_type = $(event.currentTarget).closest('tr').find("td select.documentType :selected").text().trim();
			if(document_type != '' && document_type != 'Select'){
				$(event.currentTarget).closest('tr').find('input#employee_supporting_documents').removeAttr('disabled');
			}
		},
        
        delete_supporting_documents_row : function(event){
			var self = this;
			var curr_event = $(event.currentTarget)
			var document_type = '';
			if($(event.currentTarget).closest('tr').find('td i').hasClass('save_editable_employee_supporting_document')){
                document_type = $(event.currentTarget).closest('tr').find("td select.documentType :selected").text().trim();
            }
            else{
                document_type = $(event.currentTarget).closest('tr').find("td:nth-child(1) label").text().trim();
            }
            document_type = (document_type != '' && document_type != 'Select')  ? document_type : 'Current Row';
			swal({
                title: "Warning",
                  text: "Do you really want to Delete "+ document_type +" From Supporting Documents ?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                if(isconfirm){
                    curr_event.closest('.employee_supporting_documents_table_body_row').remove();
                }
            });
		},
        
        add_supporting_documents_row : function(event){
			//This funtion would add a new row for Supporting Documents
			var self = this;
			var rowId = Math.floor(Math.random() * 26) + Date.now()
			var currentTableBody = $(event.currentTarget).parents('.supporting_documents_card_header').find('.employee_supporting_documents_table_body');
			currentTableBody.append(QWeb.render('add_employee_supporting_documents_detail',{rowId : rowId,session:session}));
			self.dpds.push({
                'model': 'document.type',
                'fields': ["id", "name"],
                'filter': 'name',
                'operator': 'ilike',
                'elementId': '#document_type'+ rowId,
                'event': ['keyup'],
                'sorting_field': ["id"],
                'dependent_value2': 'is_employee'
            });
            self.dpd_load(self.data);
		},
        
        render_form16_details: function(event, data){
            var self = this;
            self.$el.find(".form16DetailsSection").empty().append(QWeb.render("employee_form16_details_template", {form16_details: data,session: session}));
        },

        render_appraisal_details: function(event, data){
            var self = this;
            self.dpds.push({
                'model': 'account.fiscalyear',
                'fields': ["id", "code"],
                'filter': 'code',
                'operator': 'ilike',
                'elementId': '#employee_payslip_fiscal_year_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
                'modal_type': 'payslip_fiscal_year',
            }, {
                'model': 'account.fiscalyear',
                'fields': ["id", "code"],
                'filter': 'code',
                'operator': 'ilike',
                'elementId': '#employee_increment_letter_fiscal_year_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
                'modal_type': 'increment_letter_fiscal_year',
            }, {
                'model': 'account.period',
                'fields': ["id", "code"],
                'filter': 'code',
                'operator': 'ilike',
                'elementId': '#employee_payslip_fiscal_period_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
                'modal_type': 'payslip_fiscal_period',
            },);
            self.$el.find(".appraisalDetailsSection").empty().append(QWeb.render("employee_appraisal_details_template", {pay_slip_details: data['payslip_data'],session: session}));
            if(data['scheme_opted'] == 'Old' || data['scheme_opted'] == false){
	            if(data['employeeTaxObj'] != ''){
	            	self.$el.find(".appraisalDetailsSection .employee_salary_tds_tody").empty().append(data['employeeTaxObj']);
	            	self.$el.find(".appraisalDetailsSection .employee_salary_tds_tody tr").removeAttr("style");
	            	self.$el.find(".appraisalDetailsSection .total_tax_payable_amount").text(data['total_tax_payable']);
	            	self.$el.find(".appraisalDetailsSection .total_tax_paid_amount").text(data['ytdTDS']['TDS']);
	            	self.$el.find(".appraisalDetailsSection .total_tax_yet_to_pay_amount").text(data['tax_to_be_paid']);
	        	} else {
	            	self.$el.find(".appraisalDetailsSection .employee_salary_tds_tody").empty().append(`<tr class="odd"><td valign="top" colspan="4" class="dataTables_empty" style="text-align:center;">No Data Available</td></tr>`);
	            	self.$el.find(".appraisalDetailsSection .tax_data_row").hide();
	            }
	        } else if(data['scheme_opted'] == 'New') {
            	self.$el.find(".appraisalDetailsSection #CurrentYeardTDSDetailsSection #CurrentYeardTDSDetails .accordion-body .CurrentYeardTDSDetailsTable").empty(); //.append(`<div class="row">Not Applicable, as you have opted New Regime</div>`);
            	// self.$el.find(".appraisalDetailsSection .tax_data_row").hide();
            	self.$el.find(".appraisalDetailsSection .total_tax_payable_amount").text(data['total_tax_payable']);
            	self.$el.find(".appraisalDetailsSection .total_tax_paid_amount").text(data['ytdTDS']['TDS']);
            	self.$el.find(".appraisalDetailsSection .total_tax_yet_to_pay_amount").text(data['tax_to_be_paid']);
            }
            self.dpd_load(self.data);
        },
        
        render_payslip_details: function(event, data){
            var self = this;
            self.dpds.push({
                'model': 'account.fiscalyear',
                'fields': ["id", "code"],
                'filter': 'code',
                'operator': 'ilike',
                'elementId': '#employee_payslip_fiscal_year_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
                'modal_type': 'payslip_fiscal_year',
            }, {
                'model': 'account.period',
                'fields': ["id", "code"],
                'filter': 'code',
                'operator': 'ilike',
                'elementId': '#employee_payslip_fiscal_period_id',
                'event': ['keyup'],
                'sorting_field': ["id"],
                'modal_type': 'payslip_fiscal_period',
            },);
            self.$el.find(".paySlipDetailsSection").empty().append(QWeb.render("employee_payslip_details_template", {session: session}));
            self.dpd_load(self.data);
        },

        click_downloadEmployeeForm16: function(event, data){
            var self = this;
            var ids = [];
            ids.push($(event.currentTarget).attr('id'));
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_employee_form16_data?id='+ids, 
                'nodestroy': true, 
                'target': 'current',
                'form16_ids': ids,
            });
        },
        
        click_downloadEmployeePaySlipOld: function(event, data){
            var self = this;
            var ids = [];
            ids.push($(event.currentTarget).attr('id'));
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_employee_payslips_data?id='+ids, 
                'nodestroy': true, 
                'target': 'current',
                'payslip_ids': ids,
            });
        },
        
        click_downloadEmployeePaySlip: function(event, data){
            var self = this;
            var fiscalyear_id = self.$el.find("#employee_payslip_fiscal_year_id").val();
            var fiscalperiod_id =  self.$el.find("#employee_payslip_fiscal_period_id").val();
            var error_message = ''
            if(fiscalyear_id == '' || fiscalyear_id == null){
				error_message += '<li>Please Select Year to Download Payslip </li>'
			}
			if(fiscalperiod_id == '' || fiscalperiod_id == null){
				error_message += '<li>Please Select Month to Download Payslip</li>'
			}
			if(error_message != ''){
				$.toast({
                        heading: 'Warning',
                        text: error_message,
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
			}
			else{
	            self.do_action({ 
	                'type': 'ir.actions.act_url', 
	                'url': '/download_employee_fiscal_year_payslips_data?fiscalyearid='+fiscalyear_id+'&periodid='+fiscalperiod_id+'&employee_id='+self.EmployeeProfileId,
	                'nodestroy': true, 
	                'target': 'current',
	                'fiscalyearid': fiscalyear_id,
	                'periodid': fiscalperiod_id,
	                'employee_id': self.EmployeeProfileId,
	            });
            }
        },
        
        click_downloadEmployeeIncrementLetter: function(event, data){
            var self = this;
            var fiscalyear_id = self.$el.find("#employee_increment_letter_fiscal_year_id").val();
            var error_message = ''
            if(fiscalyear_id == '' || fiscalyear_id == null){
				error_message += '<li>Please Select Year to Download Increment Letters</li>'
			}
			if(error_message != ''){
				$.toast({
                        heading: 'Warning',
                        text: error_message,
                        showHideTransition: 'slide',
                        icon: 'error',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
			}
			else{
	            self.do_action({ 
	                'type': 'ir.actions.act_url', 
	                'url': '/download_employee_fiscal_year_increment_letter_data?fiscalyearid='+fiscalyear_id+'&employee_id='+self.EmployeeProfileId,
	                'nodestroy': true, 
	                'target': 'current',
	                'fiscalyearid': fiscalyear_id,
                    'employee_id': self.EmployeeProfileId,
	            });
            }
        },
        
        keyup_salaryStructurePassword : function(event){
			var self = this;
			if (event.keyCode == 13) {
                self.$el.find('.validateSalaryStructurePassword').trigger('click');
            }
		},
        
        keyup_form16Password: function(event){
            var self = this;
            if (event.keyCode == 13) {
                self.$el.find('.validateForm16Password').trigger('click');
            }
        },
        
        keyup_payslipPassword: function(event){
			var self = this;
			if (event.keyCode == 13) {
                self.$el.find('.validatePayslipPassword').trigger('click');
            }
		},

        keyup_appraisalPassword: function(event){
			var self = this;
			if (event.keyCode == 13) {
                self.$el.find('.validateAppraisalPassword').trigger('click');
            }
		},

        change_employee_family_member_age: function(event) {
            var self = this;
            var dob = $(event.currentTarget).val();
            var valid_dob = moment(dob, 'dd/mm/yyyy'.toUpperCase(), true).format('MM/DD/YYYY');
            if(valid_dob != 'Invalid date'){
                dob = new Date(valid_dob);
                var today = new Date();
                var age = Math.floor((today - dob) / (365.25 * 24 * 60 * 60 * 1000));
                $(event.currentTarget).closest('tr').find('#employee_family_member_age').val(age);
            }
            else{
                $(event.currentTarget).closest('tr').find('#employee_family_member_age').val('');
            }
        },
        
        remove_spouse_option_for_single_widow_maritatus_status : function (){
            var self = this;
            var row_count = self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length;
            var restricted_relationship_for_single = ['Spouse','Son','Daughter'];
            var marital_status = self.$el.find('#employee_marital_status').val(); 
            
            if(marital_status == 'Single' && typeof(marital_status) != 'undefined'){
                if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                    self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                        for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                            $(this).find("#employee_family_member_relationship >option[value='"+ restricted_relationship_for_single[index]+"']").remove();
                        }
                    });
                }
            }
            if(marital_status == 'Widowed' && typeof(marital_status) != 'undefined'){
                if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                    self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                        //for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                            $(this).find("#employee_family_member_relationship >option[value='Spouse']").remove();
                        //}
                    });
                }
            }
            if(marital_status == 'Single' && row_count >= 3){
                self.$el.find('.add_new_family_member').hide();
            }
            else{
                self.$el.find('.add_new_family_member').show();
            }
        },
        
        change_employee_marital_status : function(event){
            var self = this;
            var row_count = self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length;
            var restricted_relationship_for_single = ['Spouse','Son','Daughter'];
            var is_spouse = false;
            var spouse_row = '';
            var is_son = false;
            var son_row = '';
            var is_daughter = false;
            var daughter_row = '';
            var is_empty = false;
            var empty_row = '';         
            var selected_marital_status = $(event.currentTarget).val()
            var relationship_options_ele = [];
            
            if(selected_marital_status == 'Single' && row_count >= 3){
                self.$el.find('.add_new_family_member').hide();
            }
            else{
                self.$el.find('.add_new_family_member').show();
            }
            
            if(selected_marital_status == 'Single' || selected_marital_status == 'Widowed'){
                if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                    self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                        if($(this).find('td i').hasClass('save_editable_employee_family_member')){
                            if($(this).find("td select#employee_family_member_relationship").val() == 'Spouse' && (selected_marital_status == 'Single' || selected_marital_status == 'Widowed')){
                                is_spouse = true;
                                //spouse_row = $(this);
                                relationship_options_ele.push($(this))
                            }
                            if($(this).find("td select#employee_family_member_relationship").val() == 'Son' && selected_marital_status == 'Single'){
                                is_son = true;
                                //son_row = $('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='Son']").parent().parent().parent();
                                relationship_options_ele.push($('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='Son']").parent().parent().parent())
                            }
                            if($(this).find("td select#employee_family_member_relationship").val() == 'Daughter' && selected_marital_status == 'Single'){
                                is_daughter = true;
                                //daughter_row = $('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='Daughter']").parent().parent().parent();
                                relationship_options_ele.push($('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='Daughter']").parent().parent().parent())
                            }
                            /*if($(this).find("td select#employee_family_member_relationship").val() == '' && (selected_marital_status == 'Single' || selected_marital_status == 'Widowed')){
                                is_empty = true;
                                //empty_row = $('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='']").parent().parent().parent();
                                relationship_options_ele.push($('table#employee_family_member_table  tr.employee_family_member_table_body_row').find("#employee_family_member_relationship >option[value='']").parent().parent().parent());
                            }*/
                        }
                        else{
                            if($(this).find('td label#employee_family_member_relationship').text().trim() == 'Spouse' && (selected_marital_status == 'Single' || selected_marital_status == 'Widowed')){
                                is_spouse = true;
                                //spouse_row = $(this);
                                relationship_options_ele.push($(this))
                            }
                            if($(this).find('td label#employee_family_member_relationship').text().trim() == 'Son' && selected_marital_status == 'Single'){
                                is_son = true;
                                //son_row = $(this);
                                relationship_options_ele.push($(this))
                            }
                            if($(this).find('td label#employee_family_member_relationship').text().trim() == 'Daughter' && selected_marital_status == 'Single'){
                                is_daughter = true;
                                //daughter_row = $(this);
                                relationship_options_ele.push($(this))
                            }
                        }
                    });
               if(is_spouse || is_son || is_daughter){
                    var error_message = selected_marital_status == 'Single' ? selected_marital_status+' will remove Spouse,Son or Daughter' : selected_marital_status+' will remove Spouse';
                    swal({
                      title: "Warning",
                      text: "Changing to "+error_message+" Details present in Family Members Information. <br/> Do you really want to proceed?",
                      type: "warning",
                      showCancelButton: true,
                      confirmButtonText: "Yes, Proceed!",
                      confirmButtonColor: "var(--color-primary-dft)",
                      html:true,
                      closeOnConfirm: true
                    },
                    function(isconfirm){
                        if(isconfirm){ 
                            /*spouse_row != '' ? spouse_row.find('.delete_employee_family_member').click() : false;
                            son_row != '' ? son_row.find('.delete_employee_family_member').click() : false;
                            daughter_row != '' ? daughter_row.find('.delete_employee_family_member').click() : false;
                            empty_row != '' ? empty_row.find('.delete_employee_family_member').click() : false;*/
                            if(relationship_options_ele.length > 0){
                                for(var index=0;index < relationship_options_ele.length; index++){
                                    relationship_options_ele[index].remove()
                                }
                            }
                        }
                        else{
                            self.$el.find('#employee_marital_status').val(self.marital_status);
                        }
                     });
                }
                else{
                    //Removing Spouse,Son,Daughter for Selecting Single
                    if(selected_marital_status == 'Single' && typeof(selected_marital_status) != 'undefined'){
                        if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                            self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                                for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                                    $(this).find("#employee_family_member_relationship >option[value='"+ restricted_relationship_for_single[index]+"']").remove();
                                }
                            });
                        }
                    }
                    //Removing Spouse for Selecting Widowed
                    if(selected_marital_status == 'Widowed' && typeof(selected_marital_status) != 'undefined'){
                        if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                            self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                                //for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                                    $(this).find("#employee_family_member_relationship >option[value='Spouse']").remove();
                                //}
                            });
                        }
                    }
                }
                 }
                
                
            }
            else{
                //Appending Options for Selecting Othern Than Single
                self.change_options_on_change_in_marital_status();
            }
        },
        
        change_options_on_change_in_marital_status : function(){
            var self = this;
            var is_spouse_option = false;
            var is_son_option = false;
            var is_daughter_option = false;
            var restricted_relationship_for_single = ['Spouse','Son','Daughter'];
            var selected_marital_status = self.$el.find('#employee_marital_status').val();
            var relationship_ele =[];
            
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                        $(this).find("#employee_family_member_relationship >option[value='"+ restricted_relationship_for_single[index]+"']").remove();
                    }
                });
            }
            
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    if($(this).find('td i').hasClass('save_editable_employee_family_member')){
                        $(this).find('#employee_family_member_relationship').append("<option value='Spouse'>Spouse</option>");
                        $(this).find('#employee_family_member_relationship').append("<option value='Son'>Son</option>");
                        $(this).find('#employee_family_member_relationship').append("<option value='Daughter'>Daughter</option>");
                    }
                });
            }   
        },
        
        change_options_on_edit_employee_family_member_relationship : function(edit_row_ele){
            var self = this;
            var restricted_relationship_for_single = ['Spouse','Son','Daughter'];
            var selected_marital_status = self.$el.find('#employee_marital_status').val();
            var edit_row_selected_option = edit_row_ele.find("td select#employee_family_member_relationship").val();
            var selected_relationship = self.get_employee_family_relationship_options();
            if(selected_relationship.length > 0){
                for(var index=0; index < selected_relationship.length ; index ++){
                    if(self.no_duplicate_relationship.includes(selected_relationship[index]) && edit_row_ele.find('td i').hasClass('save_editable_employee_family_member') && selected_relationship[index] != edit_row_selected_option){
                        edit_row_ele.find("#employee_family_member_relationship >option[value='"+ selected_relationship[index]+"']").remove();
                    }
                    if(selected_marital_status == 'Single'){
                        for(var index=0; index < restricted_relationship_for_single.length ; index ++){
                            edit_row_ele.find("#employee_family_member_relationship >option[value='"+ restricted_relationship_for_single[index]+"']").remove();
                        }
                    }
                    if(selected_marital_status == 'Widowed'){
                        edit_row_ele.find("#employee_family_member_relationship >option[value='Spouse']").remove();
                    }
                }
            }
            edit_row_ele.find("#employee_family_member_first_name").focus();
        }, 
        
        change_employee_family_member_relationship : function(event){
            var self = this;
            var rowIndex = $(event.currentTarget).closest('tr').index();
            var selected_relationship = $(event.currentTarget).closest('tr').find("td select#employee_family_member_relationship").val();
            var index = 0 ;
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    if($(this).find('td i').hasClass('save_editable_employee_family_member') && index != rowIndex && self.no_duplicate_relationship.includes(selected_relationship)){
                        $(this).find("#employee_family_member_relationship >option[value='"+ selected_relationship+"']").remove();
                    }
                    index++;
                });
            }
            
        },
        
        deleted_option_employee_family_member_relationship : function(value){
            var self = this;
            var row_count = self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length;
            var relationship_options = [];
            var selected_marital_status = self.$el.find('#employee_marital_status').val();
            var last_row_ele = self.$el.find("table#employee_family_member_table  tr:last");
            var deleted_relationship = value;
            last_row_ele.find('#employee_family_member_relationship').find('option').each(function() {
                relationship_options.push($(this).val())
            });
            
            //Appending Deleted Row Selected Relationship to all other row options which will become eligigble to
            if(selected_marital_status == 'Single' && ! deleted_relationship == 'Spouse'){
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    if($(this).find('td i').hasClass('save_editable_employee_family_member') && self.no_duplicate_relationship.includes(deleted_relationship)  && !(relationship_options.includes(deleted_relationship))){
                        $(this).find('#employee_family_member_relationship').append("<option value="+deleted_relationship+">"+deleted_relationship+"</option>");
                    }
                });
            }
            }
            
            if(selected_marital_status == 'Single' && row_count >= 3){
                self.$el.find('.add_new_family_member').hide();
            }
            else{
                self.$el.find('.add_new_family_member').show();
            }
        },
        
        get_employee_family_relationship_options: function() {
            var self = this;
            var selected_options = [];
            if (self.$el.find("table#employee_family_member_table  tr.employee_family_member_table_body_row").length > 0) {
                self.$el.find('table#employee_family_member_table  tr.employee_family_member_table_body_row').each(function() {
                    if($(this).find('td i').hasClass('save_editable_employee_family_member')){
                        selected_options.push($(this).find("td select#employee_family_member_relationship").val())
                    }
                    else{
                        selected_options.push($(this).find('td label#employee_family_member_relationship').text().trim())
                    }
                });
            }
            return selected_options
        },
        
        change_permanent_address: function() {
            var self = this;
            var address_check = self.$el.find('#addressflexSwitchCheckChecked').prop('checked');
            if (address_check == true) {
                self.$el.find('#employee_current_address_street').val(self.$el.find('#employee_permanent_address_street').val());
                self.$el.find('#employee_current_address_street2').val(self.$el.find('#employee_permanent_address_street2').val());
                self.$el.find('#employee_current_address_city').val(self.$el.find('#employee_permanent_address_city').val());
                /*self.$el.find('#employee_current_address_landmark').val(self.$el.find('#employee_permanent_address_landmark').val());*/
                self.$el.find('#employee_current_address_zipcode').val(self.$el.find('#employee_permanent_address_zipcode').val());
                /*self.$el.find('#employee_current_duration_of_stay_from').val(self.$el.find('#employee_permanent_duration_of_stay_from').val());
                self.$el.find('#employee_current_duration_of_stay_to').val(self.$el.find('#employee_permanent_duration_of_stay_to').val());
                self.$el.find('input[name=employee_current_nature_of_stay]').filter('[value="' + (self.$el.find('input[name=employee_permanent_nature_of_stay]:checked').val()) + '"]').attr('checked', true);
                */
                if(self.$el.find('#employee_permanent_address_country_id').select9('data').length > 0){
                    var $countryOption = $("<option selected='selected'></option>").val(self.$el.find('#employee_permanent_address_country_id').select9('data')[0]['id']).text(self.$el.find('#employee_permanent_address_country_id').select9('data')[0]['text']);
                    self.$el.find('#employee_current_address_country_id').append($countryOption).trigger('change');
                }
                if(self.$el.find('#employee_permanent_address_state_id').select9('data').length > 0){
                    var $stateOption = $("<option selected='selected'></option>").val(self.$el.find('#employee_permanent_address_state_id').select9('data')[0]['id']).text(self.$el.find('#employee_permanent_address_state_id').select9('data')[0]['text']);
                    self.$el.find('#employee_current_address_state_id').append($stateOption).trigger('change');
                }
            }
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
                                sorting_field: dpd.sorting_field,
                            }
                            if (dpd.elementId == '#employee_permanent_address_state_id') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#employee_permanent_address_country_id').val();
                            }
                            if (dpd.elementId == '#employee_current_address_state_id') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#employee_current_address_country_id').val();
                            }
                            if (dpd.elementId == '#employee_profile_bank_state') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#employee_profile_bank_country').val();
                            }
                            if (dpd.elementId == '#employee_profile_bank_country') {
                                query['current_field_id'] = dpd.elementId;
                            }
                            if('modal_type' in dpd){
                                if (dpd.elementId == '#employee_payslip_fiscal_period_id') {
                                    query['current_field_id'] = dpd.elementId;
                                    query['dependent_value'] = self.$('#employee_payslip_fiscal_year_id').val();
                                    query['dependent_value2'] = parseInt(self.EmployeeProfileId)
                                }
                                else{
                                    query['current_field_id'] = dpd.elementId;
                                    query['dependent_value2'] = parseInt(self.EmployeeProfileId)
                                }
                            }
                            if(dpd.model == 'document.type'){
                                console.log("dpd['dependent_value2']",dpd, dpd.dependent_value2)
                                query['dependent_value2'] = dpd.dependent_value2
                            }
                            return query;
                        },
                        processResults: function(data, params) {
                            var results = [];
                            //var index = 0
                            var total_count = 0;
                            var page = params.page || 1;
                            var ip_data = jQuery.parseJSON(data);
                            total_count = ip_data.total_count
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
          
          click_aside_nav: function(event){
            var self = this;
            self.$el.find('.aside-div .nav-item').removeClass('active');
            if (window.matchMedia('(min-device-width: 275px)').matches && window.matchMedia('(max-device-width: 950px)').matches)
            {
            	self.$el.find('.inner-content').removeClass('collapsedLeftSteps');
            }
            self.$el.find(event.currentTarget).closest('.nav-item').addClass('active');
            self.current_tab_class = $(event.currentTarget).closest('.nav-item').attr('class');
            var data_target_el = self.$el.find(self.$el.find(event.currentTarget).attr("data-target"))
            setTimeout(function(){
                data_target_el.find('input:not(#employeeSalaryStructureEffectiveDate):text:visible:first').focus();
            }, 300);
        },
        
        toggle_menu: function() {
            var self = this;
            self.$el.find('.inner-content').toggleClass('collapsedLeftSteps');
            if(self.$el.find('.inner-content').hasClass('collapsedLeftSteps')){
                self.$el.find('.employee_mobile_tel_col').attr('style','width:19% !important;')
                self.$el.find('.employee_mobile_col').attr('style','width:81% !important;')
                self.$el.find('.employee_alt_mobile_tel_col').attr('style','width:19% !important;')
                self.$el.find('.employee_alt_mobile_col').attr('style','width:81% !important;')
                self.$el.find('.employee_agency_mobile_col').attr('style','padding-left: 0px !important;')
                self.$el.find('.employee_supervisor_mobile_col').attr('style','padding-left: 0px !important;')
                self.$el.find('.employee_hr_mobile_col').attr('style','padding-left: 0px !important;')
            }
            else{
                self.$el.find('.employee_mobile_tel_col').removeAttr('style')
                self.$el.find('.employee_mobile_col').removeAttr('style')
                self.$el.find('.employee_alt_mobile_tel_col').removeAttr('style')
                self.$el.find('.employee_alt_mobile_col').removeAttr('style')
                self.$el.find('.employee_agency_mobile_col').removeAttr('style')
                self.$el.find('.employee_supervisor_mobile_col').removeAttr('style')
                self.$el.find('.employee_hr_mobile_col').removeAttr('style')
            }
        },

        action_mouse_up: function(e) {
            var self = this;
            var viewportWidth = window.innerWidth;
            /*if (viewportWidth <= 1024) {*/
                /*if (e.target != self.$el.find('.menu-left-steps')[0] && !$(e.target).hasClass('evi-menu') && !$(e.target).hasClass('btn')) {*/
                    self.$el.find('.inner-content').removeClass('collapsedLeftSteps');
                /*}*/
            /*}*/
        },
        
        click_init_calendar_icon: function(event){
			if($(event.currentTarget).hasClass('salary_structure_calendar_icon')){
				$(event.currentTarget).parents('.salary_structure_block_card_header').find('input#employeeSalaryStructureEffectiveDate').focus();
				$(event.currentTarget).parents('.salary_structure_block_card_header').find('input#employeeSalaryStructureEffectiveDate').datepicker('show');
			}
			else{
	            $(event.currentTarget).parent('a').siblings('input').focus();
	            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
            }
        },
        
        employee_date_of_birth_change: function() {
            var self = this;
            var dob = self.$el.find('#employee_date_of_birth');
            var valid_dob = moment(dob.val(), 'dd/mm/yyyy'.toUpperCase(), true).format('MM/DD/YYYY');
            if(valid_dob != 'Invalid date'){
                dob = new Date(valid_dob);
                var today = new Date();
                var age = Math.floor((today - dob) / (365.25 * 24 * 60 * 60 * 1000));
                self.$el.find('#employee_age').val(age);
            }
            else{
                self.$el.find('#employee_age').val('');
            }
        },
        
		click_previousEmployeeTab: function(event){
            var self = this;
            self.$el.find('.list-leftSteps.nav-pills > .active').prev('li').find('a').trigger('click');
            $('body').scrollTop(self.$el.find('.site-content').offset().top);
        },
        
        /*click_nextEmployeeTab: function(event){
            var self = this;
            self.$el.find('.list-leftSteps.nav-pills > .active').next('li').find('a').trigger('click');
            $('body').scrollTop(self.$el.find('.site-content').offset().top);
        },*/
        
        /* --------------- Employee Education Functions ----------------*/
        
        delete_employee_education_detail : function(event){
			var self = this;
			var education_record_id = $(event.currentTarget).attr('education_id');
			var education_type = $(event.currentTarget).attr('education_type');
			swal({
		   		title: "Warning",
				  text: "Do you really want to Delete "+education_type+" Education Details?",
				  type: "warning",
				  showCancelButton: true,
				  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
				  closeOnConfirm: true,
				},
				function(isconfirm){
				if(isconfirm){
		            var edu_data = {
		                'education_details_id': parseInt(education_record_id),
		                'employee_id': parseInt(self.EmployeeProfileId)
		            };
		            rpc.query({
		                model: 'employee.education.details',
		                method: 'delete_education_details',
		                args: [edu_data],
		            }).then(function(result) {
						self.education_details_data = result;
		                self.render_education_details(result);
		            });
        		}// isconfirm ends
			});
		},
        
        edit_education_details : function(event){
			var self = this;
			var education_data = {};
			education_data['id'] = $(event.currentTarget).attr('education_id');
			education_data['employee_id'] = self.EmployeeProfileId;
			education_data['degree'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('degree');
			education_data['specialization'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('specialization');
			education_data['education_type'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('education_type');
			education_data['marks_obtained'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('marks_obtained');
			education_data['institute_name'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('institute_name');
			education_data['university_name'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('university_name');
			education_data['from_date'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('from_date');
			education_data['to_date'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('to_date');
			education_data['year_of_passing'] = self.$el.find('.EmployeeEducationUploadedDetails_'+education_data['id']).attr('year_of_passing');
			
			//education_data['education_document_file'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file');
			education_data['education_document_file_name'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file_name');
			education_data['education_document_file_size'] = self.$el.find('.EmployeeEducationUploadedFileDetails_'+education_data['id']).attr('education_document_file_size');
			//console.log('Inside Edit = ',education_data)
			education_data['education_certificate_file_name'] = self.$el.find('.EmployeeEducationUploadedCertFileDetails_'+education_data['id']).attr('education_certificate_file_name');
			education_data['education_certificate_file_size'] = self.$el.find('.EmployeeEducationUploadedCertFileDetails_'+education_data['id']).attr('education_certificate_file_size');
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.candidate.education.details',
                name: 'Edit Education Details',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                data: education_data,
            },{'on_close':function(e){
				rpc.query({
	                model: 'employee.education.details',
	                method: 'read_education_data',
	                args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
	            }).then(function(result) {
					self.education_details_data = result;
					self.render_education_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");	
                $(".graduation_modal").find(".o_action").removeClass("o_action");
            });
		},
		
        add_education_details : function(event){
			var self = this;
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.candidate.education.details',
                name: 'Upload Education Details',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                data: {},
            },{'on_close':function(e){
				rpc.query({
	                model: 'employee.education.details',
	                method: 'read_education_data',
	                args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
	            }).then(function(result) {
					self.education_details_data = result;
					self.render_education_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");	
                $(".graduation_modal").find(".o_action").removeClass("o_action");
              });
		},
		
		render_resume_tab_details : function(event){
			var self = this;
			self.render_education_details(self.education_details_data);
			self.render_employment_details(self.employment_details_data);
		},
		
		render_education_details: function(data){
			var self = this;
			//console.log('Inside Render = ',data)
			self.$el.find('.education_timeline_div').empty()
			if(data.length > 0){
				self.$el.find('.education_timeline_div').append(QWeb.render("employee_education_timeline_template", {
                	education_details:data,session: session
            	}))
			}
			else{
				self.$el.find('.education_timeline_div').append(QWeb.render('NoDataTemplate'));
			}
			if (session.is_admin == false) {
                if (self.employee_profile_status != 'Initiated') {
                    self.$el.find('.education_div_row .education_timeline_div').find('.edit_education').removeClass('education_details_timeline_block');
                    self.$el.find('.education_div_row .education_timeline_div').find('.delete_employee_education_detail').remove();
                    self.$el.find('.addEducationDetails').remove();
                }
			}
			$('[data-bs-toggle="tooltip"]').each(function() {
                var options = {'html': true, 'title': $(this).attr('title')};
                $(this).tooltip(options);
            });
		},

		render_reimbursement_details: function(data){
			var self = this;
			rpc.query({
                model: 'employee.reimbursement.details',
                method: 'read_pending_reimbursement_data',
                args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
            }).then(function(result) {
                self.$el.find('.employee_reimbursement_card_section').empty().append(QWeb.render('employee_reimbursement_employee_tree_template', {data:result, session: session}));
            });
		},

		/* --------------- Employee Employment Functions ------------------------*/
		
		delete_employee_employment_detail : function(event){
			var self = this;
			var employment_record_id = $(event.currentTarget).attr('employment_id');
			var organisation_name = $(event.currentTarget).attr('organisation_name');
			swal({
		   		title: "Warning",
				  text: "Do you really want to Delete "+organisation_name+" Employment Details?",
				  type: "warning",
				  showCancelButton: true,
				  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
				  closeOnConfirm: true,
				},
				function(isconfirm){
				if(isconfirm){
		            var employment_data = {
		                'employment_details_id': parseInt(employment_record_id),
		                'employee_id': parseInt(self.EmployeeProfileId)
		            };
		            rpc.query({
		                model: 'employee.employment.details',
		                method: 'delete_employment_details',
		                args: [employment_data],
		            }).then(function(result) {
						self.employment_details_data = result;
						self.render_employment_details(result);
		            });
        		}// isconfirm ends
			});
		},
		
		click_delete_employment_file: function(event){
			$(event.currentTarget).parents('.separateDocContent').remove();
			$('.employee_SignedOfferLetter_warning').removeClass("text-danger");
        },
        
		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				if($(event.currentTarget).attr('id') == 'employee_supporting_documents_label'){
					self.change_employee_supporting_document(event, event.originalEvent.dataTransfer.files);
				}
				else{
                	self.changeEmployeeSignedOfferLetterLabel(event, event.originalEvent.dataTransfer.files);
                }
            }
        },
        
        dragPreventDefaultInsurance: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
                self.changeEmployeeInsuranceCardLabel(event, event.originalEvent.dataTransfer.files);
            }
        },
        
        changeEmployeeInsuranceCardLabel: function(event,ipfiles=[]){
            var self = this;
            $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').show();
            $(event.currentTarget).parents('.insurance_card_details_div').find(".employee_InsuranceCard_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.insurance_card_details_div').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
                $.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
                                $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCardDocRows').show();
                                $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = formatBytes(files[i].size,2)
                                data['is_converted'] = true;
//                                data['file_size'] = ((files[i].size/1000)/1000).toFixed(2)
                                data['file'] =  upload.target.result.split(',')[1];
                                data['model'] = 'employee.insurance.card.data';
                                $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCardDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
                                $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').addClass("text-danger");
                    }
                });
            }
            else{
                $(event.currentTarget).parents('.insurance_card_details_div').find('.employee_InsuranceCard_warning').addClass("text-danger");
            }
        },
        
        changeEmployeeSignedOfferLetterLabel: function(event,ipfiles=[]){
            var self = this;
            $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').show();
            $(event.currentTarget).parents('.signed_offer_letter_details_div').find(".employee_SignedOfferLetter_warning").removeClass("text-danger");
            if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.separateDocContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
                $.each(files, function (i) {
                    var data = {};
                    var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
                        $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').removeClass("text-danger");
                        var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
                                $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employmentSignedOfferLetterDocRows').show();
                                $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
                                data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
                                data['file_size'] = Math.floor(files[i].size/1000);
                                data['file'] =  upload.target.result.split(',')[1];
                                data['file_data_type'] = 'signed_offer_letter'
                                console.log("data", $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employmentSignedOfferLetterDocRowsUL'))
                                $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employmentSignedOfferLetterDocRowsUL').append(QWeb.render('separateViewDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
                                $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
                        $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').addClass("text-danger");
                    }
                });
            }
            else{
                $(event.currentTarget).parents('.signed_offer_letter_details_div').find('.employee_SignedOfferLetter_warning').addClass("text-danger");
            }
        },
        
        click_viewIdentityDocument: function(event) {
            var self = this;
            var currentEle = $(event.currentTarget);
            if ($(event.currentTarget).attr('data') == undefined) {
                rpc.query({
                    model: 'employee.identity.information',
                    method: 'get_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id'),}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                        self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        self.$el.find('#modalViewDoc').modal('show');
                        self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                        self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).attr('data_file_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).attr('data');
                    self.$el.find('#modalViewDoc').modal('show');
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
        
        click_deleteIdentityDocument: function(event) {
            var self = this;
            var identity_details_id = $(event.currentTarget).attr('data_id');
            var identity_type = typeof($(event.currentTarget).attr('upload_label')) === 'undefined' ? $(event.currentTarget).parent().parent().parent().parent().find('.card-title').text().trim() : $(event.currentTarget).attr('upload_label');
            swal({
                title: "Warning",
                  text: "Do you really want to Delete "+identity_type+" Details?",
                  type: "warning",
                  showCancelButton: true,
                  confirmButtonText: "Yes, Proceed!",
                  confirmButtonColor: "var(--color-primary-dft)",
                  closeOnConfirm: true,
                },
                function(isconfirm){
                    if(isconfirm){
                        var identity_details = {
                            'identity_details_id': parseInt(identity_details_id),
                            'employee_id': parseInt(self.EmployeeProfileId)
                        };
                        rpc.query({
                            model: 'employee.identity.information',
                            method: 'delete_identity_details',
                            args: [identity_details],
                        }).then(function(result) {
                            self.identity_details_data = result
                            self.render_identity_details(self.identity_details_data);
                        });
                     }
                  });
        },
        
        click_personal_document_upload: function(event){
            var self = this;
            var identity_data = {};
            identity_data['id'] = $(event.currentTarget).attr('data_id');
            identity_data['employee_id'] = self.EmployeeProfileId;
            identity_data['document_type'] = $(event.currentTarget).attr("upload_heading");
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.identity.document.details',
                name: 'Upload '+ $(event.currentTarget).attr("upload_heading"),
                target: 'new',
                employeeId: self.EmployeeProfileId,
                identity_type: $(event.currentTarget).attr('upload_heading'),
                data: identity_data,
            },{'on_close':function(e){
                rpc.query({
                    model: 'employee.identity.information',
                    method: 'read_identity_data',
                    args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
                }).then(function(result) {
                    self.identity_details_data = result
                    self.render_identity_details(self.identity_details_data);
                });
            }}).then(function(){
                $(".o_technical_modal.show").addClass("identity_modal");  
                $(".identity_modal").find(".o_action").removeClass("o_action");
                $(".identity_modal").find(".modal-lg").removeClass("modal-lg");
              });
        },
		
		edit_employment_details : function(event){
			var self = this;
			var employment_data = {};
			
			employment_data['id'] = $(event.currentTarget).attr('employment_id');
			employment_data['employee_id'] = self.employeeId;
            employment_data['organisation_name'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('organisation_name');
            employment_data['start_date'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('start_date');
            employment_data['end_date'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('end_date');
            employment_data['years_of_experience'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('years_of_experience');
            employment_data['job_title'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('job_title');
            employment_data['reason_leaving'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('reason_leaving');
            employment_data['employment_status']= self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('employment_status');
            employment_data['is_last_company']= self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('is_last_company');
            employment_data['work_location'] = self.$el.find('.employmentUploadedDetails_'+employment_data['id']).attr('work_location');
            
            //employment_data['offer_letter_file'] = self.$el.find('.employmentUploadedOfferLetterDetails_'+employment_data['id']).attr('offer_letter_file');
			employment_data['offer_letter_file_name'] = self.$el.find('.employmentUploadedOfferLetterDetails_'+employment_data['id']).attr('offer_letter_file_name');
			employment_data['offer_letter_file_size'] = parseInt(self.$el.find('.employmentUploadedOfferLetterDetails_'+employment_data['id']).attr('offer_letter_file_size'));
				
			//employment_data['service_letter_file'] = self.$el.find('.employmentUploadedServiceLetterDetails_'+employment_data['id']).attr('service_letter_file');
            employment_data['service_letter_file_name'] = self.$el.find('.employmentUploadedServiceLetterDetails_'+employment_data['id']).attr('service_letter_file_name');
            employment_data['service_letter_file_size'] = parseInt(self.$el.find('.employmentUploadedServiceLetterDetails_'+employment_data['id']).attr('service_letter_file_size'));
			
			employment_data['pay_slip_details'] = [];
			var payslips = self.$el.find('.employmentUploadedPayslipDetails_'+employment_data['id']);
			            payslips.each(function(data){
                var $this = $(this);
                //console.log(data)
                var payslipData = {};
                payslipData['id'] = $this.attr("payslip_id");
                payslipData['payslip_file_name'] = $this.attr("payslip_file_name");
                payslipData['payslip_file_size'] = parseInt($this.attr("payslip_file_size"));
                payslipData['file_type'] = $this.attr("file_type");
                employment_data['pay_slip_details'].push(payslipData)
             });
            // console.log('employment_details_dict = ',employment_details_dict)
			
			console.log('Edit = ',employment_data)
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.candidate.employment.details',
                name: 'Edit Employment Details',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                recordId : employment_data['id'],
                data: employment_data,
            },{'on_close':function(e){
				rpc.query({
	                model: 'employee.employment.details',
	                method: 'read_employment_data',
	                args: [{'employee_id': self.EmployeeProfileId}],
	            }).then(function(result) {
					self.employment_details_data = result;
					self.render_employment_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");	
                $(".graduation_modal").find(".o_action").removeClass("o_action");
              });
		},
		
		add_employment_details : function(event){
			var self = this;
			self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.candidate.employment.details',
                name: 'Upload Employment Details',
                target: 'new',
                employeeId: self.EmployeeProfileId,
                data: {},
            },{'on_close':function(e){
				rpc.query({
	                model: 'employee.employment.details',
	                method: 'read_employment_data',
	                args: [{'employee_id': parseInt(self.EmployeeProfileId)}],
	            }).then(function(result) {
					self.employment_details_data = result;
					self.render_employment_details(result);
	            });
			}}).then(function(){
                $(".o_technical_modal.show").addClass("graduation_modal");	
                $(".graduation_modal").find(".o_action").removeClass("o_action");
              });
		},
		
		render_employment_details : function(data){
			var self = this;
			self.$el.find('.employment_timeline_div').empty()
			if(data.length > 0){
				self.$el.find('.employment_timeline_div').append(QWeb.render("employee_employment_timeline_template", {
                	employment_details:data,session: session
            	}))
			}
			else{
				self.$el.find('.employment_timeline_div').append(QWeb.render('NoDataTemplate'));
				self.$el.find('.addEmploymentDetails').show();
				if(self.data){
					if(self.data['is_fresher']){
						self.$el.find('.employment_timeline_div').empty().append(QWeb.render('FresherTemplate'));
						self.$el.find('.addEmploymentDetails').hide();
					}
				}
			}
			if (session.is_admin == false) {
                if (self.employee_profile_status != 'Initiated') {
                    self.$el.find('.employment_div_row .employment_timeline_div').find('.edit_employment').removeClass('employment_details_timeline_block');
					self.$el.find('.employment_div_row .employment_timeline_div').find('.delete_employee_employment_detail').remove();
					self.$el.find('.addEmploymentDetails').remove();
                }
			}
			$('[data-bs-toggle="tooltip"]').each(function() {
                var options = {'html': true, 'title': $(this).attr('title')};
                $(this).tooltip(options);
            });

		},
		
		/* Employee Identity Details*/
		render_identity_details: function(data) {
            var self = this;
			self.$el.find('.personal_identity_card_section').empty().append(QWeb.render('IdentityMainBlock',{ session: session}));
			if(data){
            data.forEach(function(item) {
                if (item) {
                    if (item['document_type'] == 'PAN') {
                        self.$el.find('.pan_info_ul').remove();
                        self.$el.find('.pan_card_block .pan_data_block_div').empty().append(QWeb.render('employee_identity_buttons', {
                                                doc_data: item, session: session
                                            }));
                        self.$el.find('.pan_card_block').append(QWeb.render('UploadedDataBlock', {
                            doc_data: item, session: session
                        }));
                        //self.$el.find('.pan_card_block').find('.identity_verification_status').val(item['verification_status']);
                    } else {
                            if (item['document_type'] == 'Passport') {
                                self.$el.find('.passport_info_ul').remove();
                                self.$el.find('.passport_card_block .passport_data_block_div').empty().append(QWeb.render('employee_identity_buttons', {
                                                doc_data: item, session: session
                                            }));
                                self.$el.find('.passport_card_block').append(QWeb.render('UploadedDataBlock', {
                                    doc_data: item, session: session
                                }));
                                //self.$el.find('.passport_card_block').find('.identity_verification_status').val(item['verification_status']);
                            } else {
                                        if (item['document_type'] == 'Aadhaar') {
                                            self.$el.find('.aadhaar_info_ul').remove();
                                            self.$el.find('.aadhaar_card_block .aadhaar_data_block_div').empty().append(QWeb.render('employee_identity_buttons', {
                                                doc_data: item, session: session
                                            }));
                                            self.$el.find('.aadhaar_card_block').append(QWeb.render('UploadedDataBlock', {
                                                doc_data: item, session: session
                                            }));
                                            //self.$el.find('.aadhaar_card_block').find('.identity_verification_status').val(item['verification_status']);
                                        }
                                        else {
                                            if (item['document_type'] == 'Current Address Proof Document') {
                                                self.$el.find('.current_address_proof_info_ul').remove();
                                                self.$el.find('.current_address_proof_card_block .current_address_data_data_block_div').empty().append(QWeb.render('employee_identity_buttons', {
                                                    doc_data: item, session: session
                                                }));
                                                self.$el.find('.current_address_proof_card_block').append(QWeb.render('UploadedDataBlock', {
                                                    doc_data: item, session: session
                                                }));
                                                //self.$el.find('.aadhaar_card_block').find('.identity_verification_status').val(item['verification_status']);
                                            }
                                            else{
                                                if (item['document_type'] == 'EPFO') {
                                                    self.$el.find('.epfo_info_ul').remove();
                                                    self.$el.find('.epfo_card_block .epfo_data_block_div').empty().append(QWeb.render('employee_identity_buttons', {
                                                            result: item['response'],
                                                            doc_data: item,
                                                            api_data: item['response_text'], session: session
                                                        }));
                                                    self.$el.find('.epfo_card_block').append(QWeb.render('UploadedDataBlock', {
                                                        result: item['response'],
                                                        doc_data: item,
                                                        api_data: item['response_text'], session: session
                                                    }));
                                                    self.$el.find('.epfo_card_block').find('.identity_verification_status').val(item['verification_status']);
                                                }
                                            }
                                }
                            }
                        }
                    }
                });
            }
        },
        
        click_view_employment_payslip: function(event) {
            var self = this;
            var currentEle = $(event.currentTarget);
            if ($(event.currentTarget).attr('data') == undefined) {
                rpc.query({
                    model: 'employee.payslip.information',
                    method: 'get_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id')}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('doc_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').show();
                        $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						$('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').hide();
						$('#modalViewDoc .embed_data_exp_img').show();
						$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).attr('doc_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').show();
                    $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					$('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').hide();
					$('#modalViewDoc .embed_data_exp_img').show();
					$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
        
        click_view_employee_resume_tab_file: function(event) {
				var self = this;
				var currentEle = $(event.currentTarget);
				var modelName = '';
				var fileNameAttr = '';
				var args = {};
				if(currentEle.hasClass('view_employee_education_file')){
					modelName = 'employee.education.details';
					if(currentEle.hasClass('certificate_doc')){var doc_name = 'education_certificate_file'}
					else{var doc_name = 'education_document_file'}
					args = {'doc_id': currentEle.attr('education_id'),'doc_name':doc_name};
				}
				else if(currentEle.hasClass('view_employee_employment_file')){
					modelName = 'employee.employment.details';
					if(currentEle.hasClass('offer_doc')){var doc_name = 'offer_letter_file'}
					if(currentEle.hasClass('service_doc')){var doc_name = 'service_letter_file'}
					args = {'doc_id': currentEle.attr('employment_id'),'doc_name': doc_name};
				}
				else if(currentEle.attr('model') == 'employee.insurance.card.data'){
					modelName = 'employee.insurance.card.data',
					args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'file_data'};
				}
				else if(currentEle.attr('model') == 'employee.supporting.documents'){
                    modelName = 'employee.supporting.documents',
                    args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'document_file'};
                }
				else{
					modelName = 'employee.profile';
					args = {'doc_id': parseInt(currentEle.attr('data_id')),'doc_name':'signed_offer_letter'};
				}
	            fileNameAttr = currentEle.hasClass('view_separateViewDocs') ? 'file_name' : 'data_file_name';
	            if ($(event.currentTarget).attr('data') == undefined || $(event.currentTarget).attr('data') == 'false') {
	                rpc.query({
	                    model: modelName,
	                    method: 'get_document_file_data',
	                    args: [args],
	                }).then(function(result) {
	                    currentEle.attr('data', result['attachment_data']);
	                    if (currentEle.attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
	                        var data_file = currentEle.attr('data');
	                        self.$el.find('#modalViewDoc').modal('show');
	                        self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
	                        self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
	                        self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
	                    } else {
	                        var data_file = currentEle.attr('data');
	                        self.$el.find('#modalViewDoc').modal('show');
	                        self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
	                        self.$el.find('#modalViewDoc .embed_data_exp_img').show();
	                        self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
	                    }
	                });
	            } else {
	                if ($(event.currentTarget).attr(fileNameAttr).trim().split('.').at(-1) == 'pdf') {
	                    var data_file = $(event.currentTarget).attr('data');
	                    self.$el.find('#modalViewDoc').modal('show');
	                    self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
	                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
	                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
	                } else {
	                    var data_file = $(event.currentTarget).attr('data');
	                    self.$el.find('#modalViewDoc').modal('show');
	                    self.$el.find('#modalViewDoc .embed_data_exp_doc').hide();
	                    self.$el.find('#modalViewDoc .embed_data_exp_img').show();
	                    self.$el.find('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
	                }
	            }
	        },
          
          destroy: function() {
            $('.headerKeyAttributes').empty();
            this._super.apply(this, arguments);
        },
      });
      
      var candidate_identity_document_details = AbstractAction.extend({
        events:{
            "click .save_document_data": 'click_save_document_data',
            'change #UploadDocFile': 'changeUploadDocFile',
            'click .edit_identity_doc': 'click_edit_identity_doc',
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'keyup #UploadDocNumber' : 'validate_document_number',
            'keyup #UploadDocFileNumber' : 'validate_document_number',
            'keyup #UploadDocNumberCheck' : 'validate_document_number',
        },
        
        init:function(parent,options){
            this._super(parent, options);
            this.employeeId = options.employeeId;
            this.data = options.data || {};
            this.identity_type = options.identity_type.trim();
            this.new_upload = options.new_upload || false;
            this.max_length = undefined;
        },
        
        start: function() {
            var self=this;
            self.$el.empty();
            if(self.identity_type.trim() == 'PAN'){self.max_length = 10}
            if(self.identity_type.trim() == 'Driving License'){self.max_length = 16}
            if(self.identity_type.trim() == 'Aadhaar'){self.max_length = 12}
            if(self.identity_type.trim() == 'EPFO'){self.max_length = 12}
            if(self.identity_type.trim() == 'Passport'){self.max_length = 9}
            rpc.query({
                    model: 'employee.identity.information',
                    method: 'read_identity_data',
                    args: [{'id':self.data['id'],'employee_id': parseInt(self.employeeId), 'type': self.data['document_type']}],
                }).then(function(result) {
                    self.data = result[0] || {};
                    self.$el.append(QWeb.render('employee_identification_data_template', {'data': self.data, 'type': self.identity_type,'max_length': self.max_length,session: session}));
                    /*self.$el.find("#employee_date_of_birth").datepicker({
                        format: "dd/mm/yyyy",
                        autoclose: true,
                        todayBtn: "linked",
                        maxViewMode: 'years',
                        endDate: new Date(new Date().setDate(new Date().getDate() - 1)) //new Date(), //new Date().setFullYear(new Date().getFullYear() - 18)
                    });*/
                });
        },
        
        click_init_calendar_icon : function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },
        
        validate_document_number: function(event){
            var self = this;
            var currentEle = $(event.currentTarget);
            var doc_data = {};
            doc_data['document_number'] = self.$el.find('#UploadDocNumber').val().trim();
            if(self.identity_type == 'Passport'){
                doc_data['document_file_number'] = self.$el.find('#UploadDocFileNumber').val().trim();
            }
            else{
                doc_data['document_file_number'] = self.$el.find('#UploadDocFileNumber').val();
            }
            var doc_number_check = self.$el.find('#UploadDocNumberCheck').val().trim();
            if(self.identity_type != 'Passport')
                var data_check =  doc_number_check.toUpperCase() == doc_data['document_number'];
            else
                var data_check =  doc_number_check.toUpperCase() == doc_data['document_file_number'];
            
            if(currentEle.attr('validate_field') == 'Document Number' || currentEle.attr('id') == 'UploadDocNumber'){   
                if(doc_data['document_number'] == ''){
                    self.$el.find('#UploadDocNumber').addClass('border-danger');
                }
                else{
                    self.$el.find('#UploadDocNumber').removeClass('border-danger');
                    if(self.identity_type.trim() == 'PAN'){
                        var pan_regex = /[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}$/;
                        if(!pan_regex.test(doc_data['document_number'])){    
                            self.$el.find('#UploadDocNumber').addClass('border-danger');
                          } 
                          else{
                            self.$el.find('#UploadDocNumber').removeClass('border-danger');
                        }
                    }
                }
            }
            if(currentEle.attr('validate_field') == 'Document File Number' || currentEle.attr('id') == 'UploadDocFileNumber'){
                if(self.identity_type == 'Passport'){
                    if(doc_data['document_file_number'] == ''){
                        self.$el.find('#UploadDocFileNumber').addClass('border-danger');
                    }
                    else{
                        self.$el.find('#UploadDocFileNumber').removeClass('border-danger');
                    }
                }
            }
            if(currentEle.attr('validate_field') == 'Re-Enter Document Number' || currentEle.attr('validate_field') == 'Re-Enter Document File Number' || currentEle.attr('id') == 'UploadDocNumberCheck'){
                if(doc_number_check == ''){
                    self.$el.find('#UploadDocNumberCheck').addClass('border-danger');
                }
                else{
                    if(data_check == false){
                        self.$el.find('#UploadDocNumberCheck').addClass('border-danger');
                    }
                    else{
                        self.$el.find('#UploadDocNumberCheck').removeClass('border-danger');
                    }
                }
            }
        },
        
        click_save_document_data: function(event){
            var self = this;
            var doc_data = {};
            self.$el.find(".save_document_data").attr("disabled", 'true');
            var check_flag = true;
            var error_message = '';
            //framework.blockUI();
            doc_data['id'] = self.$el.find('.DocumentId').val();
            doc_data['employee_id'] = parseInt(self.employeeId);
            doc_data['document_type'] = this.identity_type;
            doc_data['name_on_document'] = self.$el.find('#UploadDocName').val().trim();
            doc_data['document_number'] = self.$el.find('#UploadDocNumber').val().trim();
            doc_data['document_file_name'] = self.$el.find(".UploadDocData").attr('data_file_name');
            if(self.$el.find(".UploadDocData").attr('data_file')){
                doc_data['document_file'] = self.$el.find(".UploadDocData").attr('data_file');
                doc_data['document_file_size'] = self.$el.find(".UploadDocData").attr('data_file_size');
            }
            if(self.identity_type == 'Passport'){
                doc_data['document_file_number'] = self.$el.find('#UploadDocFileNumber').val().trim();
                //doc_data['date_of_birth'] = self.$el.find("#employee_date_of_birth").val();
                }
            else
                doc_data['document_file_number'] = self.$el.find('#UploadDocFileNumber').val();
            var doc_number_check = self.$el.find('#UploadDocNumberCheck').val().trim();
            if(self.identity_type != 'Passport')
                var data_check =  doc_number_check == doc_number_check;
            else
                var data_check =  doc_number_check == doc_number_check;
            
            
            if(doc_data['document_number'] == ''){
                check_flag = false;
                error_message += '<li>Please Enter '+self.identity_type.trim()+' Number</li>';
                self.$el.find('#UploadDocNumber').addClass('border-danger');
            }
            else{
                if(self.identity_type.trim() == 'PAN'){
                    var pan_regex = /[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
                    if(!pan_regex.test(doc_data['document_number'])){      
                        check_flag = false;
                        error_message += '<li>Please Enter Valid Pan Number</li>';
                        self.$el.find('#UploadDocNumber').addClass('border-danger');
                      } 
                      else{
                        self.$el.find('#UploadDocNumber').removeClass('border-danger');
                    }
                }
            }
            if(self.identity_type == 'Passport'){
                if(doc_data['document_file_number'] == ''){
                    check_flag = false;
                    error_message += '<li>Please Enter '+self.identity_type.trim()+' File Number</li>';
                    self.$el.find('#UploadDocFileNumber').addClass('border-danger');
                }
                else{
                    self.$el.find('#UploadDocFileNumber').removeClass('border-danger');
                }
              /*  if(doc_data['date_of_birth'] == ''){
                    check_flag = false;
                    error_message += '<li>Please Enter Date Of Birth</li>';
                    self.$el.find("#employee_date_of_birth").addClass('border-danger');
                }
                else{
                    $("#employee_date_of_birth").val(self.$el.find("#employee_date_of_birth").val()).trigger("change");
                    $("#employee_date_of_birth").datepicker("destroy");
                    $("#employee_date_of_birth").datepicker({
                        format: "dd/mm/yyyy",
                        autoclose: true,
                        maxViewMode: 'years',
                        //todayBtn: "linked",
                        endDate: new Date(new Date().setDate(new Date().getDate() - 1)) //new Date(), //new Date().setFullYear(new Date().getFullYear() - 18)
                    });
                }*/
            }
            if(doc_number_check == ''){
                //This changes will be reverted
                //self.$el.find('#UploadDocNumberCheck').addClass('border-danger');
                //self.identity_type == 'Passport' ? error_message += '<li>Please Re-Enter Valid '+self.identity_type.trim()+' File Number</li>' : error_message += '<li>Please Re-Enter Valid '+self.identity_type.trim()+'  Number</li>';
                //check_flag = false;
            }
            else{
                if(data_check == false){
                    self.identity_type == 'Passport' ? error_message += '<li>'+self.identity_type.trim()+' File Number and Re-Enter '+self.identity_type.trim()+' File Number should be same</li>' : error_message += '<li>'+self.identity_type.trim()+' Number and Re-Enter '+self.identity_type.trim()+' Number should be same</li>';
                    check_flag = false;
                }
                else{
                    self.$el.find('#UploadDocNumberCheck').removeClass('border-danger');
                }
            }
            if(doc_data['name_on_document'] == ''){
                check_flag = false;
                error_message += '<li>Please Enter Name as on '+self.identity_type.trim()+'</li>';
                self.$el.find('#UploadDocName').addClass('border-danger');
            }
            else{
                self.$el.find('#UploadDocName').removeClass('border-danger');
            }
            if(doc_data['document_file_name']){
                self.$el.find('#nonemptyUploadDocDataLabel').removeClass('border-danger');
            }else{
                check_flag = false;
                error_message += '<li>Please Upload Valid '+self.identity_type.trim()+' File </li>';
                self.$el.find('#nonemptyUploadDocDataLabel').addClass('border-danger');
            }
            if(check_flag){
                rpc.query({
                    model: 'employee.identity.information',
                    method: 'save_parsed_document',
                    args: [{'doc_data': doc_data,}],
                }).then(function(result) {
                    self.$el.find(".save_document_data").removeAttr('disabled');
                    $('.modal-header .close').click();
                    //framework.unblockUI();
                });
            }
            else{
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
                    heading: 'Validation Error(s) !',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right', 
                    loader: true,  
                    stack : 1,
                    hideAfter : 5000, 
                    loaderBg: '#FFB91D'  
                });
                self.$el.find(".save_document_data").removeAttr('disabled');
                //framework.unblockUI();
            }
        },
        
        changeUploadDocFile: function(event) {
            var self = this;
            var identity_type_list = ['PAN','Passport','Driving License','Aadhaar']
            var fileName = $(event.currentTarget).val().split("\\").pop();
            var file = $(event.currentTarget).prop('files')[0];
            self.$el.find('.UploadDocument_filetype_warning').hide();
            //self.$el.find('.collegeEducationProvisionalSizeWarning').removeClass("text-danger");
            self.$el.find('.UploadDocument_filetype_size_warning').removeClass("text-danger");
            if(validate_fileupload(fileName)){
                if (fileName ) {
                    var reader = new FileReader();
                    reader.readAsDataURL(file);
                    reader.onload = function(upload) {
                        if (upload.total <= session.max_file_upload_size) {
                            /*self.$el.find('#nonemptyUploadDocDataLabel').removeClass('border-danger');
                            self.$el.find('.UploadDocumentSizeWarning').removeClass("text-danger");*/
                            self.$el.find('.UploadDocument_filetype_size_warning').removeClass("text-danger");
                            self.$el.find('.UploadDocData').attr('data_file', upload.target.result.split(',')[1]);
                            self.$el.find('.UploadDocData').attr('data_file_name', fileName);
                            self.$el.find('.UploadDocData').attr('data_file_size', Math.round((4 * Math.ceil((upload.target.result.split(',')[1].length / 3)) * 0.5624896334383812) / 1000, 2));
                            self.$el.find('#nonemptyUploadDocDataLabel').text(fileName);
                            //var parse_method = 'parse_';
                            //var parse_identity_type = identity_type_list.includes(self.identity_type.trim()) ? self.identity_type.trim().toLowerCase():null;
                            //if (parse_identity_type)
                                //parse_identity_type = parse_identity_type.replace(/ /g, '_');
                            /*if(identity_type_list.includes(self.identity_type.trim()) && fileName.trim().split('.').at(-1) != 'pdf'){
                                parse_method = parse_method+parse_identity_type+'_document';
                                self.read_ocr_document(parse_method,upload.target.result.split(',')[1])
                            } 
                            if(self.identity_type.trim() == 'Passport' && fileName.trim().split('.').at(-1) == 'pdf'){
                                parse_method = parse_method+parse_identity_type+'_pdf_document';
                                self.read_ocr_document(parse_method,upload.target.result.split(',')[1])
                            }*/
                        } else {
                            //self.$el.find('.UploadDocumentSizeWarning').addClass("text-danger");
                            self.$el.find('.UploadDocument_filetype_size_warning').addClass("text-danger");
                        }
                    };
                }
                else{
                    //self.$el.find('#nonemptyUploadDocDataLabel').addClass('border-danger');
                    self.$el.find('.UploadDocument_filetype_size_warning').addClass("text-danger");
                }
            }
            else{
                //self.$el.find('.UploadDocument_filetype_warning').show();
                self.$el.find('.UploadDocument_filetype_size_warning').addClass("text-danger");
            }
        },
      });
      
      //Employee Employment Details
      var candidate_employment_details = AbstractAction.extend({
	
		init:function(parent,options){
			this._super(parent, options);
			this.employeeId =options.employeeId;
			this.recordId = options.recordId
			this.data =options.data;
		},
		
		events : {
			'click .evi-calender-alt-2': 'click_init_calendar_icon',
			'change .employmentStartDate' : 'change_employmentStartDate',
			'change .employmentEndDate' : 'change_employmentEndDate',
			'click .save_employee_employment_data' : 'save_employee_employment_data',
			'change .employmentOfferLetterClass': 'changeEmploymentOfferLetter',
			'change .employmentServiceLetterClass':'changeEmploymentServiceLetter',
			'dragenter #employmentOfferLetterLabel': 'dragPreventDefault',
            'dragover #employmentOfferLetterLabel': 'dragPreventDefault',
            'drop #employmentOfferLetterLabel': 'dragPreventDefault',
            'click .delete_offer_letter' : 'click_delete_employment_file',
            'dragenter #employmentServiceLetterLabel': 'dragPreventDefault',
            'dragover #employmentServiceLetterLabel': 'dragPreventDefault',
            'drop #employmentServiceLetterLabel': 'dragPreventDefault',
            'click .delete_service_letter' : 'click_delete_employment_file',
            'change .is_last_company':'change_in_last_company_option',
            'change .employmentPaySlipClass' : 'changeEmploymentPaySlip',
            'dragenter #employmentPaySlipLabel': 'dragPreventDefault',
            'dragover #employmentPaySlipLabel': 'dragPreventDefault',
            'drop #employmentPaySlipLabel': 'dragPreventDefault',
            'click .delete_payslip':'click_delete_employment_file',
            'click .view_employment_doc' : 'click_view_employment_doc',
            'click .view_payslip_doc':'click_view_employment_payslip',
		},
		
		start : function(){
			var self=this;
			self.$el.empty();
			self.$el.append(QWeb.render('employee_employment_form_template', {'data': self.data,session: session}));
			if(self.data){
				if(self.data['employment_status']){
					self.$el.find('#employmentStatus').val(self.data['employment_status'])
				}
				if(self.data['offer_letter_file_name']){
					var data = {}
					data['file_name'] = self.data['offer_letter_file_name'];
                    data['file_type'] = self.data['offer_letter_file_name'].trim().split('.').at(-1).trim();
                    data['file_size'] = self.data['offer_letter_file_size'];
                    data['id'] = self.recordId
                    self.$el.find('.employmentOfferLetterDocRows').show();
                    self.$el.find('.employment_offer_letter_div').find('.employmentOfferLetterDocRowsUL').append(QWeb.render('offerLetterDocs', {'res':data,'isDelVis':true}))
				}
				if(self.data['service_letter_file_name']){
					var data = {}
					data['file_name'] = self.data['service_letter_file_name'];
                    data['file_type'] = self.data['service_letter_file_name'].trim().split('.').at(-1).trim();
                    data['file_size'] = self.data['service_letter_file_size'];
                    data['id'] = self.recordId
                    self.$el.find('.employmentServiceLetterDocRows').show();
                    self.$el.find('.employment_service_letter_div').find('.employmentServiceLetterDocRowsUL').append(QWeb.render('serviceLetterDocs', {'res':data,'isDelVis':true}))
					
				}
				if(self.data['pay_slip_details'] && self.data['pay_slip_details'].length > 0){
					var paySlips = self.data['pay_slip_details']
					paySlips.forEach(function(paySlip){
//						console.log('result = ',paySlip)
		                var data = {};
		                data['id'] = paySlip.id;
		                data['payslip_file_name'] = paySlip.payslip_file_name;
		                data['payslip_file_size'] = parseInt(paySlip.payslip_file_size);
		                data['file_type'] = paySlip.file_type;
		                self.$el.find('.employmentPaySlipDocRows').show();
		                self.$el.find('.employment_payslip_div').find('.employmentPaySlipDocRowsUL').append(QWeb.render('paySlipDocs', {'res':data,'isDelVis':true}));
             		});
				}
				if(self.data['is_last_company'] == 'false'){
					self.$el.find('.employment_payslip_div').attr('style','display:none !important;')
				}
				else{
					self.$el.find('.employment_payslip_div').removeAttr('style')
				}
			}
			self.$el.find('.employmentStartDate').datepicker({
                format: 'dd/mm/yyyy',//session.date_format,
                autoclose: true,
                maxViewMode: 'years',
                startDate: null,//self.$el.find("#employee_date_of_birth").val() != '' ? new Date(moment(self.$el.find("#employee_date_of_birth").val(), session.date_format.toUpperCase(), true).format('MM/DD/YYYY')) : null,
                endDate: new Date(new Date().setDate(new Date().getDate() - 1)),//new Date(),
             });
             self.$el.find('.employmentEndDate').datepicker({
                format: 'dd/mm/yyyy',//session.date_format,
                autoclose: true,
                maxViewMode: 'years',
                todayBtn: "linked",
                startDate: null,//next_month_from_start_month != '' ? new Date(next_month_from_start_month.getFullYear(),next_month_from_start_month.getMonth()+1, 1) : self.$el.find("#employee_date_of_birth").val() != '' ? new Date(moment(self.$el.find("#employee_date_of_birth").val(), session.date_format.toUpperCase(), true).format('MM/DD/YYYY')) : null,
                endDate : new Date(),
             });
		},
		
		click_view_employment_payslip: function(event) {
            var self = this;
            var currentEle = $(event.currentTarget);
            if ($(event.currentTarget).attr('data') == undefined) {
                rpc.query({
                    model: 'employee.payslip.information',
                    method: 'get_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id')}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('doc_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').show();
                        $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						$('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').hide();
						$('#modalViewDoc .embed_data_exp_img').show();
						$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).attr('doc_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').show();
                    $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					$('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').hide();
					$('#modalViewDoc .embed_data_exp_img').show();
					$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
		
		click_view_employment_doc: function(event) {
            var self = this;
            var currentEle = $(event.currentTarget).parent('li');
            if ($(event.currentTarget).parent('li').attr('data') == undefined) {
                if ($(event.currentTarget).parent('li').hasClass('offerLetterContent'))
                    var doc_name = 'offer_letter_file';
                else
                    var doc_name = 'service_letter_file';
                rpc.query({
                    model: 'employee.employment.details',
                    method: 'get_document_file_data',
                    args: [{'doc_id': currentEle.attr('data_id'),'doc_name': doc_name}],
                }).then(function(result) {
                    currentEle.attr('data', result['attachment_data']);
                    if (currentEle.attr('file_name').trim().split('.').at(-1) == 'pdf') {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').show();
                        $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
						$('#modalViewDoc .embed_data_exp_img').hide();
                    } else {
                        var data_file = currentEle.attr('data');
                        $('#modalViewDoc').modal('show');
                        $('#modalViewDoc').css('z-index',9999);
                        $('#modalViewDoc .embed_data_exp_doc').hide();
						$('#modalViewDoc .embed_data_exp_img').show();
						$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                    }
                });
            } else {
                if ($(event.currentTarget).parent('li').attr('file_name').trim().split('.').at(-1) == 'pdf') {
                    var data_file = $(event.currentTarget).parent('li').attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').show();
                    $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
					$('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    var data_file = $(event.currentTarget).parent('li').attr('data');
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').hide();
					$('#modalViewDoc .embed_data_exp_img').show();
					$('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            }
        },
		
		dragPreventDefault: function(event){
            var self = this;
            event.preventDefault();
            event.stopPropagation();
            if(event.type == 'drop'){
				//var target = $(event.currentTarget).attr('id') == 'employmentOfferLetterLabel' ? true : false ;
				if($(event.currentTarget).attr('id') == 'employmentOfferLetterLabel'){
					self.changeEmploymentOfferLetter(event, event.originalEvent.dataTransfer.files);
				}
				else if($(event.currentTarget).attr('id') == 'employmentServiceLetterLabel'){
					self.changeEmploymentServiceLetter(event, event.originalEvent.dataTransfer.files);
				}
				else{
					self.changeEmploymentPaySlip(event, event.originalEvent.dataTransfer.files);
				}
            }
        },
        
        click_delete_employment_file: function(event){
			//var target = $(event.currentTarget).attr('id') == 'employmentOfferLetterLabel' ? true : false ;
			if ($(event.currentTarget).hasClass('delete_offer_letter')){
				$(event.currentTarget).parents('.offerLetterContent').remove();
				$('.employment_offer_letter_warning').removeClass("text-danger");
			}
			else if ($(event.currentTarget).hasClass('delete_service_letter')){
				$(event.currentTarget).parents('.serviceLetterContent').remove();
				$('.employment_service_letter_warning').removeClass("text-danger");
			}
			else{
				$(event.currentTarget).parents('.paySlipContent').remove();
				$('.employment_payslip_warning').removeClass("text-danger");
			}
        },
        
        changeEmploymentPaySlip : function(event,ipfiles=[]){
			var self = this;
			$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').show();
            $(event.currentTarget).parents('.employment_payslip_div').find(".employment_payslip_warning").removeClass("text-danger");
			if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employment_payslip_div').find('.paySlipContent').length + files.length;
            if(files && files.length < 4 && total_length < 4){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								$(event.currentTarget).parents('.employment_payslip_div').find('.employmentPaySlipDocRows').show();
								$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').removeClass("text-danger");
                                data['payslip_file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['payslip_file_size'] = Math.floor(files[i].size/1000);
			                    data['file'] =  upload.target.result.split(',')[1];
			                    $(event.currentTarget).parents('.employment_payslip_div').find('.employmentPaySlipDocRowsUL').append(QWeb.render('paySlipDocs', {'res':data,'isDelVis':true,'ispaySlipDocsShort':false}))
                            } 
                            else{
								$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
						$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').addClass("text-danger");
					}
				});
			}
			else{
				$(event.currentTarget).parents('.employment_payslip_div').find('.employment_payslip_warning').addClass("text-danger");
            }
			
		},
        
        changeEmploymentServiceLetter : function(event,ipfiles=[]){
			var self = this;
			$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').show();
            $(event.currentTarget).parents('.employment_service_letter_div').find(".employment_service_letter_warning").removeClass("text-danger");
			if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employment_service_letter_div').find('.serviceLetterContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								$(event.currentTarget).parents('.employment_service_letter_div').find('.employmentServiceLetterDocRows').show();
								$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = Math.floor(files[i].size/1000);
			                    data['file'] =  upload.target.result.split(',')[1];
			                    $(event.currentTarget).parents('.employment_service_letter_div').find('.employmentServiceLetterDocRowsUL').append(QWeb.render('serviceLetterDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
								$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
						$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').addClass("text-danger");
					}
				});
			}
			else{
				$(event.currentTarget).parents('.employment_service_letter_div').find('.employment_service_letter_warning').addClass("text-danger");
            }
			
		},
        
        changeEmploymentOfferLetter : function(event,ipfiles=[]){
			var self = this;
			$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').show();
            $(event.currentTarget).parents('.employment_offer_letter_div').find(".employment_offer_letter_warning").removeClass("text-danger");
			if(ipfiles && ipfiles.length){
                var files = ipfiles;
            }
            else{
                var files = $(event.currentTarget).prop('files');
            }
            var total_length = $(event.currentTarget).parents('.employment_offer_letter_div').find('.offerLetterContent').length + files.length;
            if(files && files.length == 1 && total_length == 1){
				$.each(files, function (i) {
					var data = {};
            		var reg = /(.*?)\.(pdf|jpg|jpeg|png)$/i;
                    if(files[i].name.match(reg)){
						$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').removeClass("text-danger");
						var reader = new FileReader();
                        reader.readAsDataURL(files[i]);
                        reader.onload = function(upload) {
                            if (upload.total <= session.max_file_upload_size) {
								$(event.currentTarget).parents('.employment_offer_letter_div').find('.employmentOfferLetterDocRows').show();
								$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').removeClass("text-danger");
                                data['file_name'] = files[i].name;
			                    data['file_type'] = files[i].name.trim().split('.').at(-1).trim();
			                    data['file_size'] = Math.floor(files[i].size/1000);
			                    data['file'] =  upload.target.result.split(',')[1];
			                    $(event.currentTarget).parents('.employment_offer_letter_div').find('.employmentOfferLetterDocRowsUL').append(QWeb.render('offerLetterDocs', {'res':data,'isDelVis':true}))
                            } 
                            else{
								$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').addClass("text-danger");
                            }
                       }
                   }
                   else{
						$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').addClass("text-danger");
					}
				});
			}
			else{
				$(event.currentTarget).parents('.employment_offer_letter_div').find('.employment_offer_letter_warning').addClass("text-danger");
            }
		},
		
		click_init_calendar_icon : function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },
        
        evaluate_employmentExperience : function(){
			var self = this;
			var valid_startDate = self.$el.find('.employmentStartDate').val() != '' ? moment(self.$el.find('.employmentStartDate').val(), 'DD/MM/YYYY', true).format('MM/DD/YYYY'): '';
			var valid_endDate = self.$el.find('.employmentEndDate').val() != '' ? moment(self.$el.find('.employmentEndDate').val(), 'DD/MM/YYYY', true).format('MM/DD/YYYY'): '';
			
			var startDate = valid_startDate != '' || typeof(valid_startDate) != 'undefined' ? new Date(valid_startDate) : '';
	        var endDate = valid_endDate != '' || typeof(valid_endDate) != 'undefined' ?new Date(valid_endDate) : '';
	        if(valid_endDate == '')
                endDate = new Date();
	        if((startDate != '' && endDate != '') && endDate > startDate){
				var month = MonthDifference(startDate, endDate);
	            var year = Math.floor(month/12);
	            month = month%12;
	            self.$el.find('#employmentExperience').val(year + ' Year(s) and '+month + ' Month(s)');
            }
		},
        
        change_employmentStartDate : function(event){
			var self = this;
			//console.log('Inside Start Date') 
			//var current_ele = $(event.currentTarget).val();
			var start_month = $(event.currentTarget).val();
			var next_month_from_start_month = (start_month != '') ? new Date(moment(start_month, 'DD/MM/YYYY', true)) : '';
			//EMPLOYMENT START_DATE HAS BEEN SET AS MIN_DATE FOR END_DATE IN EMPLOYMENT
			self.$el.find('.employmentEndDate').datepicker("destroy");
			self.$el.find('.employmentEndDate').datepicker({
                    format: 'dd/mm/yyyy',//session.date_format,
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                    startDate: next_month_from_start_month != '' ? new Date(next_month_from_start_month.getFullYear(),next_month_from_start_month.getMonth(),next_month_from_start_month.getDate()+1) : self.$el.find("#employee_date_of_birth").val() != '' ? new Date(moment(self.$el.find("#employee_date_of_birth").val(), 'DD/MM/YYYY', true).format('DD/MM/YYYY')) : null,
                    endDate : new Date(),
             });
            if(start_month != ''){
				self.evaluate_employmentExperience();
			}
		},
		
		change_employmentEndDate : function(event){
			var self = this;
			//console.log('Inside End Date')
			//var current_ele = $(event.currentTarget);
			var end_month = $(event.currentTarget).val();
			var previous_month_from_end_month = (end_month != '') ? new Date(moment(end_month, 'DD/MM/YYYY', true)) : '';
			//EMPLOYMENT END_DATE HAS BEEN SET AS MAX_DATE FOR START_DATE IN EMPLOYMENT
			self.$el.find('.employmentStartDate').datepicker("destroy");
			self.$el.find('.employmentStartDate').datepicker({
                    format: 'dd/mm/yyyy',//session.date_format,
                    autoclose: true,
                    //todayBtn: "linked",
                    maxViewMode: 'years',
                    //startDate: self.$el.find("#employee_date_of_birth").val() != '' ? new Date(moment(self.$el.find("#employee_date_of_birth").val(), 'DD/MM/YYYY', true).format('DD/MM/YYYY')) : null,
                    endDate: previous_month_from_end_month != '' ? new Date(previous_month_from_end_month.getFullYear(),previous_month_from_end_month.getMonth(), previous_month_from_end_month.getDate()-1) : new Date(new Date().setDate(new Date().getDate() - 1)),//new Date(),
             });
             if(end_month != ''){
				self.evaluate_employmentExperience();
			}
		},
		
		save_employee_employment_data : function(event){
			var self = this;
			var employment_details_dict = {};
			var validate_employment_data = true;
			var error_message = '';
			
			employment_details_dict['id'] = self.$el.find('.employeeEmploymentId').val();
			employment_details_dict['employee_id'] = parseInt(self.employeeId);
            employment_details_dict['organisation_name'] = self.$el.find('#employementOrganisationName').val().trim();
            employment_details_dict['start_date'] = self.$el.find('#employmentStartDate').val();
            employment_details_dict['end_date'] = self.$el.find('#employmentEndDate').val();
            employment_details_dict['years_of_experience'] = self.$el.find('#employmentExperience').val();
            employment_details_dict['job_title'] = self.$el.find('#employmentJobTitle').val().trim();
            employment_details_dict['reason_leaving'] = self.$el.find('#employmentReasonLeaving').val().trim();
            employment_details_dict['employment_status']= self.$el.find('#employmentStatus').val();
            
            employment_details_dict['offer_letter_file_name'] = self.$el.find('.offerLetterContent').attr('file_name');
			employment_details_dict['offer_letter_file_size'] = parseInt(self.$el.find('.offerLetterContent').attr('file_size'));
			employment_details_dict['offer_letter_file'] = self.$el.find('.offerLetterContent').attr('data');
				
			employment_details_dict['service_letter_file_name'] = self.$el.find('.serviceLetterContent').attr('file_name');
            employment_details_dict['service_letter_file_size'] = parseInt(self.$el.find('.serviceLetterContent').attr('file_size'));
            employment_details_dict['service_letter_file'] = self.$el.find('.serviceLetterContent').attr('data');
            
            employment_details_dict['is_last_company'] = self.$el.find('.is_last_company').prop('checked');
            employment_details_dict['work_location'] = self.$el.find('#employmentLocation').val().trim()
			
			employment_details_dict['pay_slip_details'] = [];
            self.$el.find('.employmentPaySlipDocRows .paySlipContent').each(function(){
                var $this = $(this);
                var payslipData = {};
                payslipData['id'] = $this.attr("data_id");
                payslipData['payslip_file_name'] = $this.attr("doc_name");
                payslipData['payslip_file_size'] = parseInt($this.attr("file_size"));
                if($this.attr("data"))
                    payslipData['payslip_file'] = $this.attr("data");
                employment_details_dict['pay_slip_details'].push(payslipData)
             });
             
            if( !(employment_details_dict['is_last_company'])){
				employment_details_dict['pay_slip_details'] = []
			}    
			if(employment_details_dict['organisation_name'].length < 3){
				validate_employment_data = false;
				error_message += '<li>Please Enter Valid Organization Name</li>';
				self.$el.find('#employementOrganisationName').addClass('border-danger');
			}
			else{
				self.$el.find('#employementOrganisationName').removeClass('border-danger');
			}
			if(employment_details_dict['job_title'].length < 3){
				validate_employment_data = false;
				error_message += '<li> Please Enter Valid Job Title </li>';
				self.$el.find('#employmentJobTitle').addClass('border-danger');
			}
			else{
				self.$el.find('#employmentJobTitle').removeClass('border-danger');
			}
			if(employment_details_dict['start_date'].length == 0 || employment_details_dict['end_date'].length == 0){
				validate_employment_data = false;
				error_message += '<li> Please Enter Valid Start / End Date </li>';
				self.$el.find('#employmentStartDate').addClass('border-danger');
				self.$el.find('#employmentEndDate').addClass('border-danger');
			}
			else{
				self.$el.find('#employmentStartDate').removeClass('border-danger');
				self.$el.find('#employmentEndDate').removeClass('border-danger');
			}
			if(employment_details_dict['reason_leaving'].length == 0){
				validate_employment_data = false;
				error_message += '<li> Please Enter Reason Leaving </li>';
				self.$el.find('#employmentReasonLeaving').addClass('border-danger');
			}
			else{
				self.$el.find('#employmentReasonLeaving').removeClass('border-danger');
			}
			if(employment_details_dict['employment_status'].length == 0){
				validate_employment_data = false;
				error_message += '<li> Please Select Employment Status </li>';
				self.$el.find('#employmentStatus').addClass('border-danger');
			}
			else{
				self.$el.find('#employmentStatus').removeClass('border-danger');
			}
			if(employment_details_dict['employment_status'] != "Part Time"){
				if (employment_details_dict['offer_letter_file_name'] === undefined){
					validate_employment_data =false;
					error_message += '<li>Please upload valid Offer Letter </li>';
				}
				if (employment_details_dict['service_letter_file_name'] === undefined){
					validate_employment_data = false;
					error_message += '<li>Please upload valid Service Letter </li>';
				}
			}
			if(self.$el.find('.is_last_company').prop('checked')){
				if(employment_details_dict['pay_slip_details'].length == 0){
					validate_employment_data = false;
					error_message += '<li>Please upload recent 3 months payslips </li>';
				}
			}
			if(validate_employment_data){
					rpc.query({
		                model: 'employee.employment.details',
		                method: 'save_employment_details',
		                args: [employment_details_dict],
		            }).then(function(result) {
						if(result){
							self.$el.find('.save_employee_employment_data ').removeAttr('disabled');
							$('.modal-header .close').click();
						}
		            });
				}
				else{
					$.toast({
	                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
	                    heading: "Validation Error(s)",
	                    showHideTransition: 'slide',
	                    icon: 'error',
	                    position: 'top-right', 
	                    loader: true,  
	                    stack : 1,
	                    hideAfter : 5000, 
	                    loaderBg: '#FFB91D'  
	                });
	                self.$el.find('.save_employee_employment_data ').removeAttr('disabled');
					return false;
				}
		},
		
		change_in_last_company_option : function(event){
			var self = this;
			if(self.$el.find('.is_last_company').prop('checked')){
				self.$el.find('.employment_payslip_div').removeAttr('style');
				rpc.query({
	                model: 'employee.employment.details',
	                method: 'is_last_company_check_duplicated',
	                args: [parseInt(self.employeeId),self.$el.find('.employeeEmploymentId').val()],
	            }).then(function(result) {
					if(result){
						$('#is_LastCompanyNo').prop('checked',true)
						self.$el.find('.employment_payslip_div').attr('style','display:none !important;');
						$.toast({
		                    text: 'Last Working Company is already Checked in Existing Employment Details',
		                    heading: "Validation Error(s)",
		                    showHideTransition: 'slide',
		                    icon: 'error',
		                    position: 'top-right', 
		                    loader: true,  
		                    stack : 1,
		                    hideAfter : 5000, 
		                    loaderBg: '#FFB91D'  
		                });
					}
	            });
			}
			else{
				self.$el.find('.employment_payslip_div').attr('style','display:none !important;');
			}
		},        
        
	  });
      
      //Employee Education Details
      var candidate_education_details = AbstractAction.extend({
			
			init:function(parent,options){
				this._super(parent, options);
				this.employeeId =options.employeeId;
				this.data =options.data;
				this.education_type = options.education_type || '';
				//this.hscEndMonth = options.hsc_end_month;
				/*if(this.hscEndMonth == ''){
					this.hscEndMonth = options.sslc_end_month;
				}*/
				this.yop_format = 'YYYY';
				this.start_date = $("#employee_date_of_birth").val() || '';
				//this.degree_start_month = (this.hscEndMonth != '') ? new Date(moment(this.hscEndMonth, this.month_format, true).format('DD/MM/YYYY')) : '';
			},
			
			events : {
				'change #employeeEducationType':'change_employee_education_type',
				'click .evi-calender-alt-2': 'click_init_calendar_icon',
				'change .employeeEducationDocfile':'change_employeeEducationDocumentfile',
				'change .employeeEducationCertfile':'change_employeeEducationCertificatefile',
				'click .save_employee_education_data':'save_employee_education_data',
			},
			
			start : function(){
				var self=this;
				self.$el.empty();
				self.dpds = [
					{
	                    'model': 'res.degree.header',
	                    'fields': ["id", "course_full_name"],
	                    'filter': 'course_full_name',
	                    'operator': 'ilike',
	                    'elementId': '#employeeEducationDegree',
	                    'event': ['keyup'],
	                    'sorting_field': ["id"],
	                },
	                {
	                    'model': 'res.specialization.details',
	                    'fields': ["id", "name"],
	                    'filter': 'name',
	                    'operator': 'ilike',
	                    'elementId': '#employeeEducationSpecialization',
	                    'event': ['keyup'],
	                    'sorting_field': ["id"],
	                },
				];
				self.$el.append(QWeb.render('employee_education_form_template', {'data': self.data,session: session}));
				setTimeout(function(){
			   		self.dpd_load(self.data);
				}, 500);
				if(self.data){
					if (self.data['education_type']) {
						self.$el.find('#employeeEducationType').val(self.data['education_type']);
						if (self.data['education_type'] == 'Higher' || self.data['education_type'] == 'Secondary'){
							self.$el.find('#employee_education_div_specialization').attr('style', 'display:none !important;');
							self.$el.find('#employee_education_div_university_name').attr('style', 'display:none !important;');
							self.$el.find("#employee_education_div_marksheet_certificate_file").attr('style', 'display:none !important;');
						}
						else{
							self.$el.find('#employee_education_div_specialization').removeAttr('style');
							self.$el.find('#employee_education_div_university_name').removeAttr('style');
							self.$el.find("#employee_education_div_marksheet_certificate_file").removeAttr('style');
						}
		            }
		            if (self.data['education_document_file_name']) {
		                self.$el.find('#nonemptyEducationLabel').text(self.data['education_document_file_name']);
		            }
					else{
						self.$el.find('#nonemptyEducationLabel').text('No file chosen');
					}
					if (self.data['education_certificate_file_name']) {
		                self.$el.find('#nonemptyEducationCertLabel').text(self.data['education_certificate_file_name']);
		            }
					else{
						self.$el.find('#nonemptyEducationCertLabel').text('No file chosen');
					}
				}
				
				self.$el.find('.date-picker').datepicker({
	                format: 'dd/mm/yyyy',//session.date_format,
	                autoclose: true,
	                maxViewMode: 'years',
	                todayBtn: "linked",
	                startDate: null,
	                endDate : new Date(),
	             });
                
                self.$el.find('.year_picker').datepicker({
                    format: 'yyyy',
                    startView: "years",
                    minViewMode: "years",
                    maxViewMode: 'years',
                    autoclose: true,
                    startDate: $(event.currentTarget).val() ? new Date('01/01/'+(new Date(moment($(event.currentTarget).val(), 'MMMM YYYY', true).format('DD/MM/YYYY')).getFullYear())) : null,
                    endDate: new Date(),
                });
			},
			
			save_employee_education_data : function(event){
				var self = this;
				var employee_education_data = {};
				var validate_employee_education_data = true;
				var error_message = '';
				var is_school_level = false;
				self.$el.find('.save_employee_education_data').prop('disabled', 'true');
				employee_education_data['employee_id'] = parseInt(self.employeeId);
				employee_education_data['id'] = self.$el.find('.employeeEducationId').val(); 
				if(self.$el.find('#employeeEducationDegree').val()){
	            	employee_education_data['degree'] = self.$el.find('#employeeEducationDegree').val();
	            }
	            if(self.$el.find('#employeeEducationSpecialization').val()){
	            	employee_education_data['specialization'] = self.$el.find('#employeeEducationSpecialization').val();
	            }
	            employee_education_data['marks_obtained'] = self.$el.find('#employeeEducationMarksObtained').val();
            	employee_education_data['institute_name'] = self.$el.find('#employeeEducationInstituteName').val().trim();
            	employee_education_data['university_name'] = self.$el.find('#employeeEducationUniversityName').val().trim();
            	employee_education_data['from_date'] = self.$el.find('#employeeEducationFromDate').val();
            	employee_education_data['to_date'] = self.$el.find('#employeeEducationToDate').val();
            	employee_education_data['year_of_passing'] = self.$el.find('#employeeEducationYearOfPassing').val();
            	employee_education_data['education_document_file_name'] = self.$el.find('.employeeEducationDocumentData').attr('data_file_name');
            	employee_education_data['education_certificate_file_name'] = self.$el.find('.employeeEducationCertificateData').attr('data_file_name');
            	
            	if (self.$el.find('.employeeEducationCertificateData').attr('data_file')){
		            employee_education_data['education_certificate_file'] = self.$el.find('.employeeEducationCertificateData').attr('data_file');
		            employee_education_data['education_certificate_file_size'] = self.$el.find('.employeeEducationCertificateData').attr('data_file_size');
	            }
            	if (self.$el.find('.employeeEducationDocumentData').attr('data_file')){
		            employee_education_data['education_document_file'] = self.$el.find('.employeeEducationDocumentData').attr('data_file');
		            employee_education_data['education_document_file_size'] = self.$el.find('.employeeEducationDocumentData').attr('data_file_size');
	            }
	            employee_education_data['education_type'] = self.$el.find('#employeeEducationType').val();
	            
	            if(self.$el.find('#employeeEducationType').val() == null || self.$el.find('#employeeEducationType').val() ==''){
					validate_employee_education_data = false;
					error_message += '<li>Please Select Education Type </li>';
					self.$el.find('#employeeEducationType').attr('style','border-color:red !important;width:100%;');
				}
				else{
					is_school_level = self.$el.find('#employeeEducationType').val() == 'Higher' || self.$el.find('#employeeEducationType').val() == 'Secondary' ? true : false;
					self.$el.find('#employeeEducationType').attr('style','width:100%;');
				}
				if(self.$el.find('#employeeEducationDegree').val() == '' || self.$el.find('#employeeEducationDegree').val() === null){
					validate_employee_education_data = false;
					error_message += '<li>Please Select Degree </li>';
					self.$el.find('#employee_education_div_degree  > div > span > span.selection > span').attr('style','border-color:red !important;width:100%;');
				}
				else{
					self.$el.find('#employee_education_div_degree  > div > span > span.selection > span').attr('style','width:100%;');
				}
				if(!(is_school_level)){
					if(self.$el.find('#employeeEducationSpecialization').val() == '' || self.$el.find('#employeeEducationSpecialization').val() === null){
						validate_employee_education_data = false;
						error_message += '<li>Please Select Specialization</li>';
						self.$el.find('#employee_education_div_specialization > div > span > span.selection > span').attr('style','border-color:red !important;width:100%;');
					}
					else{
						self.$el.find('#employee_education_div_specialization > div > span > span.selection > span').attr('style','width:100%;');
					}
					if(employee_education_data['university_name'].length == 0 && employee_education_data['university_name'].length < 3){
						validate_employee_education_data = false;
						error_message += '<li>Please Enter Valid University Name </li>';
						self.$el.find('#employeeEducationUniversityName').attr('style','border-color:red !important;width:100%;');
					}
					else{
						self.$el.find('#employeeEducationUniversityName').attr('style','width:100%;');
					}
					//Education Certificate
					if(typeof(employee_education_data['education_certificate_file_name']) != 'undefined' && employee_education_data['education_certificate_file_name'] != ''){
						if (!(validate_fileupload(employee_education_data['education_certificate_file_name']))){
							validate_employee_education_data = false;
							error_message += '<li>Please Upload Valid Degree / Course Completion Certificate</li>';
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
						}
						else
						{
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
						}
					}
					else{
						validate_employee_education_data = false;
						error_message += '<li>Please Upload Valid Degree / Course Completion Certificate</li>';
						self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
					}
				}
				if(employee_education_data['marks_obtained'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Percentage / CGPA </li>';
					self.$el.find('#employeeEducationMarksObtained').attr('style','border-color:red !important;width:100%;');
				}
				else{
					self.$el.find('#employeeEducationMarksObtained').attr('style','width:100%;');
				}
				if(employee_education_data['institute_name'].length == 0 && employee_education_data['institute_name'].length < 3){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Valid Institute Name </li>';
					self.$el.find('#employeeEducationInstituteName').attr('style','border-color:red !important;width:100%;');
				}
				else{
					self.$el.find('#employeeEducationInstituteName').attr('style','width:100%;');
				}
				if(employee_education_data['from_date'].length == 0 || employee_education_data['to_date'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter From / To Date</li>';
					self.$el.find('#employeeEducationFromDate').attr('style','border-color:red !important;width:100%;');
					self.$el.find('#employeeEducationToDate').attr('style','border-color:red !important;width:100%;');
				}
				else{
					self.$el.find('#employeeEducationFromDate').attr('style','width:100%;');
					self.$el.find('#employeeEducationToDate').attr('style','width:100%;');
				}
				if(employee_education_data['year_of_passing'].length == 0){
					validate_employee_education_data = false;
					error_message += '<li>Please Enter Year Of Passing </li>';
					self.$el.find('#employeeEducationYearOfPassing').attr('style','border-color:red !important;width:100%;');
				}
				else{
					self.$el.find('#employeeEducationYearOfPassing').attr('style','width:100%;');
				}
				//Consolidated Marksheet 
				if(typeof(employee_education_data['education_document_file_name']) != 'undefined' && employee_education_data['education_document_file_name'] != ''){
					if (!(validate_fileupload(employee_education_data['education_document_file_name']))){
						validate_employee_education_data = false;
						error_message += '<li>Please Upload Valid Consolidated Marksheet</li>';
						self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
					}
					else
					{
						self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
					}
				}
				else{
					validate_employee_education_data = false;
					error_message += '<li>Please Upload Valid Consolidated Marksheet</li>';
					self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
				}
				
				if(validate_employee_education_data){
					rpc.query({
		                model: 'employee.education.details',
		                method: 'save_employee_education_details',
		                args: [employee_education_data],
		            }).then(function(result) {
						self.$el.find('.save_employee_education_data').removeAttr('disabled');
						if(result['status'] != false){
							$('.modal-header .close').click();
					   	}
				   		else{
							$.toast({
			                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+result['error_message']+'</ul></div>',
			                    heading: "Validation Error(s)",
			                    showHideTransition: 'slide',
			                    icon: 'error',
			                    position: 'top-right', 
			                    loader: true,  
			                    stack : 1,
			                    hideAfter : 5000, 
			                    loaderBg: '#FFB91D'  
			                });
						}
		            });
				}
				else{
					$.toast({
	                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
	                    heading: "Validation Error(s)",
	                    showHideTransition: 'slide',
	                    icon: 'error',
	                    position: 'top-right', 
	                    loader: true,  
	                    stack : 1,
	                    hideAfter : 5000, 
	                    loaderBg: '#FFB91D'  
	                });
	                self.$el.find('.save_employee_education_data').removeAttr('disabled');
					return false;
				}
			},
			
			change_employeeEducationCertificatefile: function(event){
				var self = this;
				var fileName = self.$(event.currentTarget).val().split("\\").pop();
	            var file = self.$(event.currentTarget).prop('files')[0];
	            self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
	            if (fileName && validate_fileupload(self.$(event.currentTarget).val())) {
					var reader = new FileReader();
		            reader.readAsDataURL(file);
		            reader.onload = function(upload) {
		                if (upload.total <= session.max_file_upload_size) {
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').removeClass("text-danger");
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file', upload.target.result.split(',')[1]);
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file_name', fileName);
		                    self.$el.find('#nonemptyEducationCertLabel').text(fileName);
		                    self.$el.find('.employeeEducationCertificateData').attr('data_file_size', Math.round((4 * Math.ceil((upload.target.result.split(',')[1].length / 3)) * 0.5624896334383812) / 1000, 2));
		                } else {
							self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
		                }
		            };
	            }
	            else{
					self.$el.find('.collegeEducationCertificateFormatSizeWarning').addClass("text-danger");
				}
			},
			
			change_employeeEducationDocumentfile: function(event){
				var self = this;
				var fileName = self.$(event.currentTarget).val().split("\\").pop();
	            var file = self.$(event.currentTarget).prop('files')[0];
	            self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
	            if (fileName && validate_fileupload(self.$(event.currentTarget).val())) {
					var reader = new FileReader();
		            reader.readAsDataURL(file);
		            reader.onload = function(upload) {
		                if (upload.total <= session.max_file_upload_size) {
							self.$el.find('.collegeEducationDocumentFormatSizeWarning').removeClass("text-danger");
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file', upload.target.result.split(',')[1]);
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file_name', fileName);
		                    self.$el.find('#nonemptyEducationLabel').text(fileName);
		                    self.$el.find('.employeeEducationDocumentData').attr('data_file_size', Math.round((4 * Math.ceil((upload.target.result.split(',')[1].length / 3)) * 0.5624896334383812) / 1000, 2));
		                } else {
							self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
		                }
		            };
	            }
	            else{
					self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
				}
			},
			
			change_employee_education_type : function(event){
				var self = this;
				self.education_type = self.$el.find('#employeeEducationType').val()
				self.$el.find('#employeeEducationDegree').val('').trigger('change');
				self.$el.find('#employeeEducationSpecialization').val('').trigger('change');
				if (self.$el.find('#employeeEducationType').val() == 'Higher' || self.$el.find('#employeeEducationType').val() == 'Secondary'){
					self.$el.find('#employee_education_div_specialization').attr('style', 'display:none !important;');
					self.$el.find('#employee_education_div_university_name').attr('style', 'display:none !important;');
					self.$el.find("#employee_education_div_marksheet_certificate_file").attr('style', 'display:none !important;');
				}
				else{
					self.$el.find('#employee_education_div_specialization').removeAttr('style');
					self.$el.find('#employee_education_div_university_name').removeAttr('style');
					self.$el.find("#employee_education_div_marksheet_certificate_file").removeAttr('style');
				}
			},
			
			click_init_calendar_icon : function(event){
	            $(event.currentTarget).parent('a').siblings('input').focus();
	            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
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
	                self.$el.find(dpd.elementId).select9({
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
								if (dpd.elementId == '#employeeEducationSpecialization') {
									query['current_field_id'] = dpd.elementId;
	                                query['dependent_value'] = self.$('#employeeEducationDegree').val();
	                            }  
	                            if(dpd.elementId == '#employeeEducationDegree'){
									query['dependent_value'] = self.education_type;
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
	  
     // Add Exteneded Action to Core Registry
     core.action_registry.add('hr.xploria.identity.document.details', candidate_identity_document_details);
     core.action_registry.add('hr.xploria.candidate.employment.details', candidate_employment_details);
     core.action_registry.add('hr.xploria.candidate.education.details', candidate_education_details);
     core.action_registry.add('hr.xploria.candidate.profile.tree.view', candidate_profile_tree_view_action);
     core.action_registry.add('hr.xploria.candidate.profile.form.view', candidate_profile_form_view_action);
    
});