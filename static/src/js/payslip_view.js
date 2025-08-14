odoo.define('hr_xploria.employees.payslip', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');
    
    //Employees Payslip Tree View Action
    var hrms_employees_payslip_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.filter_dict = {};
            self.search_data = {
                'order': 'ep.create_date desc',
                'start': 0,
                'length': 10
            };
        },

        events: {
            'click .check_all':'check_all',
            'click .actions_employee_submitted_input': 'click_actions_employee_submitted_input',
            'click .download_employee_payslip': 'click_download_employee_payslip',
            'click .download_employee_payslips': 'click_download_employee_payslip',
            'click .approve_employee_payslips': 'click_approve_employee_payslips',
            'click .delete_employee_payslips': 'click_delete_employee_payslips',
            'click .view_employee_payslips': 'click_view_employee_payslip',
            'click .import_export_employee_payslips': 'click_import_export_employee_payslips',
            'click .payslip_reports': 'click_payslip_reports',
            'change input[name=payslip_status_filter]':'change_payslip_status_filter',
            'click .view_employee_payslip': 'click_view_employee_payslip',
            'click .send_email_employee_payslip': 'click_send_email_employee_payslip',
            'change #fiscalyear_id' : 'change_fiscalyear_select_filter',
            'change #fiscalperiod_id': 'change_fiscalperiod_select_filter',
            
            'click .export_tds_modal_employees_form': 'click_export_tds_modal_employees_form',
            'click .export_tds_employees_form': 'click_export_tds_employees_form',
            'change #employee_export_fiscal_year_id': 'change_employee_export_fiscal_year_id',
            'change #employee_export_tds_fiscal_year_id': 'change_employee_export_tds_fiscal_year_id',
            'click .export_all_employees_form': 'click_export_all_employees_form',
            'click .export_all_modal_employees_form': 'click_export_all_modal_employees_form',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#fiscalyear_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
                {
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#fiscalperiod_id',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                },
                {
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
                },
            ];
            rpc.query({
                model: 'employee.payslip.data',
                method: 'get_employees_payslip_data',
                args: [self.search_data],
            }).then(function(result) {
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeesPayslipTreeHeader',{ 'session': session}));
                var totalRecords = result.count;
                self.fields = ["","employee_internal_id", "employee_name", "month_year",""];
                var main_search = "";
                self.$el.append(QWeb.render('payslipApprovalTreeView', {
                    result: result.data, 'session': session
                }));
                var employee_leave_data_table = self.$el.find("#employees_payslip_table").dataTable({
                    paging: true,
                    searching: true,
                    info: true,
                    "bLengthChange" : true,
                    "processing": true,
                    "serverSide": true,
                    order: [[ 1, "desc" ]],
                    lengthMenu: [
			            [10, 25, 50, -1],
			            [10, 25, 50, 'All'],
			        ],
                    "oLanguage": {
                       "sInfo" : " _START_ - _END_ of _TOTAL_ entries", 
                    },
                    "columnDefs": [
                        {
                            'targets': [0],
                            'orderable': false,
                            'searchable': false
                        },
                        {
                            'targets': [4],
                            'orderable': false,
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
                        if (data.search.value.length > 0) {
                            dtsr = (self.$el.find('#employees_payslip_search_filter').val().trim());
                            //var vall = dtsr.split(',');
                            if(self.$el.find('input:radio[name=payslip_status_filter]').is(':checked')){
								filter_dict['status_filter'] = self.$el.find('input:radio[name=payslip_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
							}
							if(self.$el.find('#fiscalyear_id').val()){
								filter_dict['fiscalyear_id'] = self.$el.find('#fiscalyear_id').val();
							}
							if(self.$el.find('#fiscalperiod_id').val()){
								filter_dict['fiscalperiod_id'] = self.$el.find('#fiscalperiod_id').val();
							}
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
							if(self.$el.find('input:radio[name=payslip_status_filter]').is(':checked')){
								filter_dict['status_filter'] = self.$el.find('input:radio[name=payslip_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
							}
							if(self.$el.find('#fiscalyear_id').val()){
								filter_dict['fiscalyear_id'] = self.$el.find('#fiscalyear_id').val();
							}
							if(self.$el.find('#fiscalperiod_id').val()){
								filter_dict['fiscalperiod_id'] = self.$el.find('#fiscalperiod_id').val();
							}
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_payslip_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'employee.payslip.data',
                            method: 'get_employees_payslip_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
/*                            $('[data-bs-toggle="tooltip"]').each(function() {
                                var options = {html: true, title: $(this).attr('ttitle')};
                                $(this).tooltip(options);
                            });
*/                        });
                    },
                    
                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employees_payslip_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employees_payslip_table_body_row')) {
                            var renRow = QWeb.render('employees_payslips_new_row', {res: data});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style")); 
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employees_payslip_table_body_row');
                        }
                        var count = 0;
                        $('[data-bs-toggle="tooltip"]').each(function() {
                            var options = {html: true, title: $(this).attr('ttitle')};
                            $(this).tooltip(options);
                        });
                    },
                    deferLoading: totalRecords
                });
                
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();
                $('#employees_payslip_search_filter').bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = $('#employees_payslip_search_filter').val();
                    var employees_payslip_table_search = self.$el.find('#employees_payslip_table').DataTable();
				    employees_payslip_table_search.search(self.filter_dict).draw();
                });
                self.dpd_load([]);
                if(!self.$el.find('#fiscalyear_id').val()){
					var $option = $("<option selected></option>").val(parseInt(result['default_fiscal_year'][0])).text(result['default_fiscal_year'][1]);
					$('#fiscalyear_id').append($option).trigger('change');
                }
            });
         },
         
         change_fiscalperiod_select_filter : function(event){
			var self = this;
			var filter_dict = {};
			filter_dict['fiscalperiod_id'] = $(event.currentTarget).val();
			self.filter_dict['global_search_value'] = self.$el.find('#employees_payslip_search_filter').val();
			
			var employees_payslip_table = self.$el.find('#employees_payslip_table').DataTable();
			employees_payslip_table.search(filter_dict['fiscalperiod_id']).draw();
		},
         
         change_fiscalyear_select_filter : function(event){
			var self = this;
			var filter_dict = {};
			self.$el.find('#fiscalperiod_id').val('').trigger('change');
			filter_dict['fiscalyear_id'] = $(event.currentTarget).val();
			self.filter_dict['global_search_value'] = self.$el.find('#employees_payslip_search_filter').val();
			
			var employees_payslip_table = self.$el.find('#employees_payslip_table').DataTable();
			employees_payslip_table.search(filter_dict['fiscalyear_id']).draw();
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
                                current_field_id: dpd.elementId
                            }
                            if (dpd.elementId == '#fiscalperiod_id') {
                                query['current_field_id'] = dpd.elementId;
                                query['dependent_value'] = self.$('#fiscalyear_id').val();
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
         
         click_actions_employee_submitted_input: function(event){
                var self = this;
                var ids = self.get_selected_ids();
                if(ids.length > 0){
                    $('.download_payslips_header').removeAttr('disabled');
                    $('.approve_payslips_header').removeAttr('disabled');
                    $('.delete_payslips_header').removeAttr('disabled');
                    $('.view_payslips_header').removeAttr('disabled');
                }else{
                    $('.download_payslips_header').attr('disabled', true);
                    $('.approve_payslips_header').attr('disabled', true);
                    $('.delete_payslips_header').attr('disabled', true);
                    $('.view_payslips_header').attr('disabled', true);
                }
            },
         
         check_all: function(event){
                var self = this;
                var check=$('.check_all').prop('checked');
                $('.chk').prop('checked', check);
                var ids = self.get_selected_ids();
                if(ids.length > 0){
                    $('.download_payslips_header').removeAttr('disabled');
                    $('.approve_payslips_header').removeAttr('disabled');
                    $('.delete_payslips_header').removeAttr('disabled');
                    $('.view_payslips_header').removeAttr('disabled');
                }else{
                    $('.download_payslips_header').attr('disabled', true);
                    $('.approve_payslips_header').attr('disabled', true);
                    $('.delete_payslips_header').attr('disabled', true);
                    $('.view_payslips_header').attr('disabled', true);
                }
            },
            
            click_import_export_employee_payslips: function(event){
                var self = this;
                self.do_action({
                    type: 'ir.actions.act_window',
                    name: "Employee Payslip Import",
                    res_model: 'payslip.template.data',
                    views: [[false, 'form']],
                    target:'new',
                })
            },

            click_payslip_reports: function(event){
                var self = this;
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'get_report_view_form_id',
                    args: [],
                }).then(function(result) {
                    self.do_action({
                        type: 'ir.actions.client',
                        name: "Employee Payslip Reports",
                        tag: 'hrms.employees.payslip.reports.view',
                        target: 'current',
                        id: result,
                    });
                });
            },

            click_view_employee_payslip: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'download_payslips_file',
                    args: [ids, false, true],
                }).then(function(result) {
                    var data_file = result['filecontent'];
		            self.$el.find('#modalViewDoc').modal('show');
		            self.$el.find('#modalViewDoc .embed_data_exp_doc').show();
                    self.$el.find('#modalViewDoc .embed_data_exp_doc').attr('src', session['web.base.url']+'/web/static/lib/pdfjs/web/viewer.html?file=/web/content/attachment.data/'+data_file+'/file_data');
                    self.$el.find('#modalViewDoc .embed_data_exp_img').hide();
                });
            },
            
            click_send_email_employee_payslip: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                rpc.query({
                    model: 'employee.payslip.data',
                    method: 'send_payslip_email',
                    args: [ids],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: 'Email Sent Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                });
            },
            
            click_download_employee_payslip: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length === 0)
                    ids.push(parseInt($(event.currentTarget).attr('id')));
                self.do_action({ 
                    'type': 'ir.actions.act_url', 
                    'url': '/download_employee_payslips_data?id='+ids, 
                    'nodestroy': true, 
                    'target': 'current',
                    'payslip_ids': ids,
                });
            },

            click_delete_employee_payslips: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                if(ids.length > 0){
                    swal({
                        title: "Warning",
                        text: "Do you really want to delete the data?",
                        type: "warning",
                        showCancelButton: true,
                        confirmButtonClass: "btn-danger",
                        confirmButtonText: "Yes, Proceed!",
                        closeOnConfirm: true
                    },
                    function(is_confirm){
                        if(is_confirm){
                            rpc.query({
                                model: 'employee.payslip.data',
                                method: 'delete_payslip_data',
                                args: [ids],
                            }).then(function(result) {
                                $.toast({
                                    heading: 'Success',
                                    text: 'Deleted Successfully',
                                    showHideTransition: 'slide',
                                    icon: 'success',
                                    position: 'top-right',
                                    loader: true,
                                    stack : 1,
                                    hideAfter : 5000,
                                    loaderBg: '#FFB91D'
                                });
                                self.start();
                            });
                        }
                    });
                }
            },

            click_approve_employee_payslips: function(event){
                var self = this;
                var ids = [];
                ids = self.get_selected_ids();
                 rpc.query({
                    model: 'employee.payslip.data',
                    method: 'approve_payslip_data',
                    args: [ids],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: 'Approved Successfully',
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right', 
                        loader: true,  
                        stack : 1,
                        hideAfter : 5000, 
                        loaderBg: '#FFB91D'  
                    });
                    self.start();
                });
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
            
        click_export_tds_employees_form: function(event){
            var self = this;
            self.$el.find("#modalExportTDSDetails").modal('hide');
            var fiscalyearid = self.$el.find('#employee_export_tds_fiscal_year_id').val();
            var fiscalperiodid = self.$el.find('#employee_export_tds_fiscal_period_id').val();
            var export_data_type = self.$el.find('#modalExportTDSDetails input:radio[name=tds_export_data_filter]:checked').val() == 'true' ? 'Latest' : 'Approved';
            // var export_format_type = self.$el.find('#modalExportTDSDetails input:radio[name=tds_export_type_filter]:checked').val() == 'true' ? 'New' : 'Old';
            self.$el.find("#modalExportTDSDetails").modal('hide');
            var ids = [];
            self.do_action({ 
                'type': 'ir.actions.act_url', 
                'url': '/download_employee_tds_file?id='+ids+'&fiscalyearid='+fiscalyearid+'&fiscalperiodid='+fiscalperiodid+'&data_type='+export_data_type, //+'&format_type='+export_format_type,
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
            var validation_flag = true;
            var fiscalyearid = self.$el.find('#employee_export_fiscal_year_id').val();
            var fiscalperiodid = self.$el.find('#employee_export_fiscal_period_id').val();
            var export_data_type = self.$el.find('#modalExportSalaryDetails input:radio[name=salary_export_data_filter]:checked').val() == 'true' ? 'Latest' : 'Approved';
            var export_format_type = self.$el.find('#modalExportSalaryDetails input:radio[name=salary_export_type_filter]:checked').val() == 'true' ? 'New' : 'Old';
            var ids = [];
            if(fiscalyearid == '' || fiscalyearid == null){
                validation_flag = false;
                self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_year_id').siblings(".select9-container").find(".select9-selection").addClass('border-danger');
            } else {
                self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_year_id').siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            }
            if(fiscalperiodid == '' || fiscalyearid == null){
                validation_flag = false;
                self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_period_id').siblings(".select9-container").find(".select9-selection").addClass('border-danger');
            } else {
                self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_period_id').siblings(".select9-container").find(".select9-selection").removeClass('border-danger');
            }
            if(validation_flag != false){
                self.$el.find("#modalExportSalaryDetails").modal('hide');
                self.do_action({
                    'type': 'ir.actions.act_url',
                    'url': '/export_employee_data?id='+ids+'&fiscalyearid='+fiscalyearid+'&fiscalperiodid='+fiscalperiodid+'&data_type='+export_data_type+'&format_type='+export_format_type,
                    'nodestroy': true,
                    'target': 'current',
                    'employee_ids': ids,
                });
            }
        },
        
        click_export_all_modal_employees_form: function(event){
            var self = this;
            self.$el.find("#employee_export_fiscal_year_id").val(null).trigger('change');
            self.$el.find("#employee_export_fiscal_period_id").val(null).trigger('change');
            self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_year_id').siblings(".select9-container").removeClass('border-danger');
            self.$el.find('#modalExportSalaryDetails #employee_export_fiscal_period_id').siblings(".select9-container").removeClass('border-danger');
            self.$el.find("#modalExportSalaryDetails").modal('show');
        },
        
        click_export_tds_modal_employees_form: function(event){
            var self = this;
            self.$el.find("#employee_export_tds_fiscal_year_id").val(null).trigger('change');
            self.$el.find("#employee_export_tds_fiscal_period_id").val(null).trigger('change');
            self.$el.find("#modalExportTDSDetails").modal('show');
        },
            
            change_payslip_status_filter : function(event){
				var self = this;
				var filter_dict = {};
				filter_dict['status_filter'] = self.$el.find('input:radio[name=payslip_status_filter]:checked').val() == 'true' ? 'Initiated' : 'Approved';
				if(filter_dict['status_filter'] == 'Approved'){
                    $('.approve_payslips_header').hide();
                    $('.delete_payslips_header').hide();
                }
                else{
                    $('.approve_payslips_header').show();
                    $('.delete_payslips_header').show();
                }
				self.filter_dict['global_search_value'] = self.$el.find('#employees_payslip_search_filter').val();
			       
		        var employees_payslip_table = self.$el.find('#employees_payslip_table').DataTable();
			    if(self.$el.find('input:radio[name=payslip_status_filter]').is(':checked')){
					//filter_dict['global_search_value'] = self.$el.find('#employees_payslip_search_filter').val();
					/*if(self.$el.find('input:radio[name=payslip_status_filter]:checked').val() != 'true'){
						self.$el.find('.dataTables_length').hide();
					}
					else{
						self.$el.find('.dataTables_length').show();
					}*/
					employees_payslip_table.search(filter_dict['status_filter']).page.len(10).draw();
				}
				else{
					employees_payslip_table.search(self.filter_dict).draw();
				}
			},
			
			destroy: function() {
	            $('.headerKeyAttributes').empty();
	            this._super.apply(this, arguments);
	        },
    });
    
     // Add Extended Action to Core Registry
    core.action_registry.add('hrms.employees.payslip.tree.view', hrms_employees_payslip_tree_view_action);
});