odoo.define('hr_xploria.employee.reimbursement.management', function(require) {
    "use strict";
    var core = require('web.core');
    var AbstractAction = require('web.AbstractAction');
    var rpc = require('web.rpc');
    var QWeb = core.qweb;
    var ajax = require('web.ajax');
    var session = require('web.session');
    var framework = require('web.framework');

    //Reimbursement Tree View Action
    var hrms_employee_reimbursement_tree_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.form_action_id = false;
            this.filter_dict = {};
            this.isFromScreen = options.fromScreen || false;
            this.default_status_filter = 'All';
            self.search_data = {
                'order': 'erd.invoice_date desc',
                'start': 0,
                'length': 10
            };
            window.onbeforeunload = function () {
               sessionStorage.removeItem('admin_filter_data');
            };

        },

        events: {
            'click .check_all': 'check_all',
            'click .chk': 'click_chk',
            'change input[name=employee_status_group_filter]': 'change_employee_status_group_filter',
            'change input[name=modal_employee_status_group_filter]': 'change_modal_employee_status_group_filter',
            'click .reimburse_payment_processed_form': 'click_reimburse_payment_processed_form',
            'click .save_reimburse_payment_processed_form': 'click_save_reimburse_payment_processed_form',
            'click .reimburse_tax_processed_form': 'click_reimburse_tax_processed_form',
            'click .save_reimburse_tax_processed_form': 'click_save_reimburse_tax_processed_form',
            'click .employee_reimbursement_tree_data': 'click_employee_reimbursement_tree_data',
            'click .reimburse_breadcrumb_home_form': 'click_reimburse_breadcrumb_home_form',
            'change #reimburse_payment_type': 'change_reimburse_payment_type',
            'change #reimburse_tax_type': 'change_reimburse_tax_type',
            'change #reimburse_date_filter_applies': 'change_reimburse_date_filter_applies',
            'change #period_tree_filter': 'change_period_tree_filter',
            'click .reimburse_clone_form': 'click_reimburse_clone_form',
            'click .approve_reimburse_form': 'click_approve_reimburse_form',
            'click .reject_reimburse_form': 'click_reject_reimburse_form',
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'click .export_approved_reimburse_form': 'click_export_approved_reimburse_form',
            'click .export_approved_reimburse_data': 'click_export_approved_reimburse_data',
            'click .export_filtered_reimburse_data': 'click_export_filtered_reimburse_data',
            'click .export_filters_reimburse_form': 'click_export_filters_reimburse_form',
            'click .create_reimburse_form': 'click_create_reimburse_form',
        },

        start: function() {
            var self = this;
            self.$el.empty();
            self.dpds = [{
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#reimburse_export_fiscal_period',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_period',
                },{
                    'model': 'account.period',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#tax_filed_period',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_period',
                },{
                    'model': 'account.period',
                    'fields': ["name", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#period_tree_filter',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                    'modal_type': 'fiscal_period',
                },{
                    'model': 'account.period',
                    'fields': ["name", "name"],
                    'filter': 'name',
                    'operator': 'ilike',
                    'elementId': '#modal_period_tree_filter',
                    'event': ['keyup'],
                    'sorting_field': ["name"],
                    'modal_type': 'fiscal_period',
                },{
                    'model': 'account.fiscalyear',
                    'fields': ["id", "code"],
                    'filter': 'code',
                    'operator': 'ilike',
                    'elementId': '#reimburse_export_fiscal_year',
                    'event': ['keyup'],
                    'sorting_field': ["id"],
                    'modal_type': 'fiscal_period',
                },
            ];
            self.search_data['search'] = JSON.stringify({'status_filter':this.default_status_filter, 'payment_type': '', 'tax_type': '', 'date_filter_applies_on': '', 'filter_date': ''});
            var admin_filter_data = sessionStorage.getItem('admin_filter_data')
            var admin_filter_data_dict = null
            if(session.is_admin){
                if(admin_filter_data && admin_filter_data != '' && admin_filter_data != null){
                    admin_filter_data_dict = JSON.parse(admin_filter_data);
                    self.search_data['search'] = admin_filter_data;
                } else {
                    self.search_data['search'] = JSON.stringify({'status_filter':"Approved", 'payment_type': '', 'tax_type': 'Not Filed', 'date_filter_applies_on': '', 'filter_date': ''});
                }
            }
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'get_reimbursement_tree_view_data',
                args: [self.search_data],
            }).then(function(result) {
                $('.headerKeyAttributes').show();
                $('.headerKeyAttributes').empty().append(QWeb.render('EmployeeReimbursementTreeHeader', {'session': session, 'isFromScreen': self.isFromScreen}));
                var totalRecords = result.count;
                self.form_action_id = result['form_action_id'];
                self.fields = ["", "reimbursement_id", "employee_name", "customer_name", "description", "bill_number", "invoice_date", "create_date", "approved_date", "total_amount", "status", "payment_status", "tax_status"];
                var main_search = "";
                self.$el.append(QWeb.render('EmployeeReimbursementTreeView', {result: result.data, 'session': session}));
                self.dpd_load([]);
                if(session.is_admin){
                    if(admin_filter_data_dict && admin_filter_data_dict != null && admin_filter_data_dict != {}){
                        $('input:checkbox[name=employee_status_group_filter]').prop('checked',false);
                        admin_filter_data_dict['status_filter'].forEach(function(item) {
                            var selected_status = item.toLowerCase();
                            self.$el.find('#employee_ftr_'+selected_status).prop('checked',true);
                        });
                        self.$el.find("#reimburse_tax_type option[value='"+admin_filter_data_dict['tax_type']+"']").attr("selected", true);
                        self.$el.find("#reimburse_payment_type option[value='"+admin_filter_data_dict['payment_type']+"']").attr("selected", true);
                        self.$el.find("#reimburse_date_filter_applies option[value='"+admin_filter_data_dict['date_filter_applies_on']+"']").attr("selected", true);
                        self.$el.find("#period_tree_filter option[value='"+admin_filter_data_dict['filter_date']+"']").attr("selected", true);
                        self.$el.find("#employee_reimburse_search_filter").val(admin_filter_data_dict['global_search_value']);
                    } else {
                        $('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
                        self.$el.find('#employee_ftr_approved').prop('checked',true);
                        self.$el.find("#reimburse_tax_type option").eq(1).prop('selected', true);
                    }
                }
                self.$el.find(".date-picker").each(function() {
                    $(this).datepicker({
                        format: 'dd/mm/yyyy',
                        autoclose: true,
                        todayBtn: "linked",
                        maxViewMode: 'years',
                    });
                });
                var employee_reimburse_table = self.$el.find("#employee_profile_reimburse_tree_view_table").dataTable({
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
                    "columnDefs": [{
                            'targets': [0],
                            'orderable': false
                        }
                    ],
                    fnRowCallback: function(nRow, aData, iDisplayIndex) {
                        return nRow;
                    },

                    // Will show datatable info only if The record count is more than 10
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
                            dtsr = (self.$el.find('#employee_reimburse_search_filter').val().trim());
                            $('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
					        	var dtsr_arr = dtsr.split(',')
	                            if(JSON.stringify(dtsr_arr) == JSON.stringify(filter_dict['status_filter'])){
									dtsr='';
								}
					        }
					        filter_dict['payment_type'] = self.$el.find("#reimburse_payment_type").val();
					        filter_dict['tax_type'] = self.$el.find("#reimburse_tax_type").val();
					        filter_dict['date_filter_applies_on'] = self.$el.find("#reimburse_date_filter_applies").val();
					        filter_dict['filter_date'] = self.$el.find("#period_tree_filter").val() || '';
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        } else {
                            $('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
					          	selectedStatus[index] = $(this).val();
					        });
					        if(selectedStatus.length > 0){
					        	filter_dict['status_filter']=selectedStatus;
					        }
					        filter_dict['payment_type'] = self.$el.find("#reimburse_payment_type").val();
					        filter_dict['tax_type'] = self.$el.find("#reimburse_tax_type").val();
					        filter_dict['date_filter_applies_on'] = self.$el.find("#reimburse_date_filter_applies").val();
					        filter_dict['filter_date'] = self.$el.find("#period_tree_filter").val() || '';
                            filter_dict['global_search_value'] = (dtsr).trim();
                            searchData.search = JSON.stringify(filter_dict);
                        }
                        // replacing quotes to avoid issue in query
                        searchData.search = searchData.search.replace("'", "''");
                        sessionStorage.setItem("admin_filter_data", searchData.search);
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_reimburse_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        searchData.globalSearch = self.globalSearch;
                        rpc.query({
                            model: 'employee.reimbursement.details',
                            method: 'get_reimbursement_tree_view_data',
                            args: [searchData],
                        }).then(function(result) {
                            totalRecords = result.count;
                            var resultData = {};
                            resultData['draw'] = data['draw'];
                            resultData['recordsTotal'] = totalRecords;
                            resultData['recordsFiltered'] = totalRecords;
                            resultData['data'] = result.data;
                            callback(resultData);
                        });
                    },

                    createdRow: function(row, data, index) {
                        if (self.filter_dict) {
                            $("input[aria-controls=employee_profile_reimburse_tree_view_table]").val(self.filter_dict['global_search_value'])
                        }
                        if (!$(row).hasClass('employee_profile_reimburse_tree')) {
                            var renRow = QWeb.render('employee_profile_reimburse_new_row', {asset: data, session: session});
                            var newRow = jQuery.parseHTML(renRow)[1].cells;
                            var i = 0;
                            $(row).find('td').each(function() {
                                $(this).html(newRow[i].innerHTML);
                                $(this).attr("style",$(newRow[i]).attr("style"));
                                if(i == 1 || i == 2 || i == 3 || i == 4){
                                    $(this).attr("href",$(newRow[i]).attr("href"));
                                    $(this).attr("data-bs-toggle",$(newRow[i]).attr("data-bs-toggle"));
                                    $(this).attr("data-bs-placement",$(newRow[i]).attr("data-bs-placement"));
                                    $(this).attr("title",$(newRow[i]).attr("title"));
                                }
                                if(i!=0 && i!=8){
                                    $(this).attr('class', 'employee_reimbursement_tree_data');
                                }
                                i++;
                            });
                            $(row).attr('id', data[0]);
                            $(row).addClass('employee_profile_reimburse_tree');
                        }
                        var count = 0;
                    },
                    deferLoading: totalRecords
                });

                $("input[aria-controls=employee_profile_reimburse_tree_view_table]").unbind();
                $("input[aria-controls=employee_profile_reimburse_tree_view_table]").bind('keyup', function(event) {
                    self.filter_dict['global_search_value'] = this.value;
                    employee_reimburse_table.fnFilter(this.value);
                });
                self.$el.find('.dataTables_filter input').attr("placeholder", "Search...");
                self.$el.find('.dataTables_filter').hide();

                $('#employee_reimburse_search_filter').bind('keyup', function(event) {
                    /*if (event.keyCode == 13) {*/
                    self.filter_dict['global_search_value'] = $('#employee_reimburse_search_filter').val();
                    if(self.filter_dict != ''){
                        self.$el.find('.employee_ftr_search_btn').hide();
                        self.$el.find('.employee_ftr_clear_btn').show();
                    } else {
                        self.$el.find('.employee_ftr_search_btn').show();
                        self.$el.find('.employee_ftr_clear_btn').hide();
                    }
                    self.filter_dict['from_date'] = self.search_start_date;
                    self.filter_dict['to_date'] = self.search_end_date;
                    var employee_profile_reimburse_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();
                    employee_profile_reimburse_table.search(self.filter_dict).draw();
                });
            });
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
                                if (dpd.elementId == '#period_tree_filter') {
                                    query['current_field_id'] = dpd.elementId;
                                } else {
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

        check_all: function(event){
            var self = this;
            var check=$('.check_all').prop('checked');
            $('.chk').prop('checked', check);
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                $('.employee_tree_actions').show();
                $('.reimburse_clone_header').show();
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Approved'){
                    $('.reimburse_payment_processed_header').show();
                    $('.reimburse_tax_processed_header').show();
                }
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Submitted'){
                    $('.approve_reimburse_header').show();
                    $('.reject_reimburse_header').show();
                }
            } else {
                $('.employee_tree_actions').hide();
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Approved'){
                    $('.reimburse_payment_processed_header').hide();
                    $('.reimburse_tax_processed_header').hide();
                }
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Submitted'){
                    $('.approve_reimburse_header').hide();
                    $('.reject_reimburse_header').hide();
                }
            }
        },

        click_chk: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            if(ids.length > 0){
                $('.employee_tree_actions').show();
                $('.reimburse_clone_header').show();
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Approved'){
                    $('.reimburse_payment_processed_header').show();
                    $('.reimburse_tax_processed_header').show();
                }
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Submitted'){
                    $('.approve_reimburse_header').show();
                    $('.reject_reimburse_header').show();
                }
            } else {
                $('.employee_tree_actions').hide();
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Approved'){
                    $('.reimburse_payment_processed_header').hide();
                    $('.reimburse_tax_processed_header').hide();
                }
                if($('input:checkbox[name=employee_status_group_filter]:checked').val() == 'Submitted'){
                    $('.approve_reimburse_header').hide;
                    $('.reject_reimburse_header').hide;
                }
            }
        },

        change_modal_employee_status_group_filter: function(event){
			var self = this;
			var filter_dict = {};
			var selectedStatus = [];

			if($(event.currentTarget).val()=='All'){
				$('input:checkbox[name=modal_employee_status_group_filter]').prop('checked',false)
				self.$el.find('#modal_employee_ftr_all').prop('checked',true);
			} else if($(event.currentTarget).val()=='Approved') {
				$('input:checkbox[name=modal_employee_status_group_filter]').prop('checked',false)
				self.$el.find('#modal_employee_ftr_approved').prop('checked',true);
			} else if($(event.currentTarget).val()=='Rejected'){
				$('input:checkbox[name=modal_employee_status_group_filter]').prop('checked',false)
				self.$el.find('#modal_employee_ftr_rejected').prop('checked',true);
			} else {
				self.$el.find('#modal_employee_ftr_all').prop('checked',false);
				self.$el.find('#modal_employee_ftr_approved').prop('checked',false);
			}

			$('input:checkbox[name=modal_employee_status_group_filter]:checked').each(function(index){
				selectedStatus[index] = $(this).val();
	        });
	        filter_dict['status_filter']=selectedStatus;

		    if(selectedStatus.length > 0){
			} else {
				self.$el.find('#modal_employee_ftr_all').prop('checked',true);
			}


		},

        change_employee_status_group_filter: function(event){
			var self = this;
			var filter_dict = {};
			var selectedStatus = [];

			if($(event.currentTarget).val()=='All'){
				$('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
				self.$el.find('#employee_ftr_all').prop('checked',true);
			} else if($(event.currentTarget).val()=='Approved') {
				$('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
				self.$el.find('#employee_ftr_approved').prop('checked',true);
			} else if($(event.currentTarget).val()=='Rejected'){
				$('input:checkbox[name=employee_status_group_filter]').prop('checked',false)
				self.$el.find('#employee_ftr_rejected').prop('checked',true);
			} else {
				self.$el.find('#employee_ftr_all').prop('checked',false);
				self.$el.find('#employee_ftr_rejected').prop('checked',false);
				self.$el.find('#employee_ftr_approved').prop('checked',false);
			}

			$('input:checkbox[name=employee_status_group_filter]:checked').each(function(index){
				selectedStatus[index] = $(this).val();
	        });
	        filter_dict['status_filter']=selectedStatus;
            var employee_profile_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();

		    if(selectedStatus.length > 0){
				employee_profile_table.search(filter_dict['status_filter']).draw();
			} else {
				self.$el.find('#employee_ftr_all').prop('checked',true);
				employee_profile_table.search([]).draw();
			}
			self.$el.find('.check_all').prop('checked', false);
			self.$el.find('.chk').prop('checked', false);
		},

        get_selected_ids: function(){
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

        click_reimburse_payment_processed_form: function(event){
            var self = this;
            self.$el.find("#modalReimbursePayment #payment_date").val('');
            self.$el.find("#modalReimbursePayment #payment_description").val('');
            self.$el.find("#modalReimbursePayment #payment_date").each(function() {
                $(this).datepicker({
                    format: 'dd/mm/yyyy',
                    autoclose: true,
                    todayBtn: "linked",
                    maxViewMode: 'years',
                });
            });
            self.$el.find('#modalReimbursePayment').modal('show');
        },

        click_save_reimburse_payment_processed_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            var payment_date = self.$el.find("#modalReimbursePayment #payment_date").val();
            var payment_description = self.$el.find("#modalReimbursePayment #payment_description").val();
            if(payment_date != ''){
                rpc.query({
                    model: 'employee.reimbursement.details',
                    method: 'process_reimburse_payment',
                    args: [ids, payment_date, payment_description],
                }).then(function(result) {

                    self.start();
                    self.$el.find('#modalReimbursePayment').modal('hide');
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
                });
            } else {
                $.toast({
                    text: 'Please enter Payment Date',
                    heading: 'Warning',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
            }
        },

        click_reimburse_tax_processed_form: function(event){
            var self = this;
//            self.$el.find("#modalReimburseTax #tax_filed_date").val('');
            self.$el.find("#modalReimburseTax #tax_description").val('');
            self.$el.find("#modalReimburseTax #tax_filed_period").val(null).trigger('change');
//            self.$el.find("#modalReimburseTax #tax_filed_date").each(function() {
//                $(this).datepicker({
//                    format: 'dd/mm/yyyy',
//                    autoclose: true,
//                    todayBtn: "linked",
//                    maxViewMode: 'years',
//                });
//            });
            self.$el.find('#modalReimburseTax').modal('show');
        },

        click_save_reimburse_tax_processed_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
//            var tax_filed_date = self.$el.find("#modalReimburseTax #tax_filed_date").val();
            var tax_filed_period_id = self.$el.find("#modalReimburseTax #tax_filed_period").val();
            var tax_description = self.$el.find("#modalReimburseTax #tax_description").val();
            var tax_status = self.$el.find("#modalReimburseTax #tax_status").val();
            var error_message = '';
            var tax_filed_flag = true;
            if(tax_filed_period_id == '' || tax_filed_period_id == null){
                error_message += '<li>Please Enter Tax Filed Month/Year</li>';
                tax_filed_flag = false;
            }
            if(tax_status == '' || tax_status == null){
                error_message += '<li>Please Enter Tax Status</li>';
                tax_filed_flag = false;
            }

            if(tax_filed_flag){
                rpc.query({
                    model: 'employee.reimbursement.details',
                    method: 'process_reimburse_tax',
                    args: [ids, tax_filed_period_id, tax_description, tax_status],
                }).then(function(result) {
                    self.$el.find('#modalReimburseTax').modal('hide');
                    self.start();
                    if(result.status == 'Error'){
                        $.toast({
                            text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+result.error_message+'</ul></div>',
                            heading: 'Warning',
                            showHideTransition: 'slide',
                            icon: 'error',
                            position: 'top-right',
                            loader: true,
                            stack : 1,
                            hideAfter : 10000,
                            loaderBg: '#FFB91D'
                        });
                    }else{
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
            } else {
                $.toast({
                    text: '<div style="text-align:left; text-justify: inter-word;"><ul>'+error_message+'</ul></div>',
                    heading: 'Warning',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
            }
        },

        click_employee_reimbursement_tree_data: function(event){
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.popup.view',
                name: 'Reimbursement Data',
                target: 'new',
                reimbursementId: $(event.currentTarget).closest('tr').attr('id'),
            },{'on_close':function(e){
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_modal");
                $(".o_technical_modal.show.reimbursement_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".reimbursement_modal").find(".o_action").removeClass("o_action");
            });
        },

        click_reimburse_breadcrumb_home_form: function(event){
            var self = this;
            if(self.isFromScreen != false){
				this.do_action({
	                type: 'ir.actions.client',
	                tag: self.isFromScreen,
	                target: 'current',
	            });
	            self.destroy();
			}
        },

        change_reimburse_payment_type: function(event){
            var self = this;
            var filter_dict = {};
            filter_dict['payment_type'] = $(event.currentTarget).val();
            var employee_profile_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();
            employee_profile_table.search(filter_dict['payment_type']).draw();
        },

        change_reimburse_tax_type: function(event){
            var self = this;
            var filter_dict = {};
            filter_dict['tax_type'] = $(event.currentTarget).val();
            var employee_profile_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();
            employee_profile_table.search(filter_dict['tax_type']).draw();
        },

        change_reimburse_date_filter_applies: function(event){
            var self = this;
            var filter_dict = {};
            filter_dict['date_filter_applies_on'] = $(event.currentTarget).val();
            var employee_profile_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();
            employee_profile_table.search(filter_dict['date_filter_applies_on']).draw();
        },

        change_period_tree_filter: function(event){
            var self = this;
            var filter_dict = {};
            filter_dict['filter_date'] = $(event.currentTarget).val() || '';
            var employee_profile_table = self.$el.find('#employee_profile_reimburse_tree_view_table').DataTable();
            employee_profile_table.search(filter_dict['filter_date']).draw();
        },

        click_reimburse_clone_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'clone_reimbursement_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },

        click_approve_reimburse_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'approve_reimbursement_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },

        click_reject_reimburse_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            swal({
                title: "Warning",
                text: "Do you really want to Reject The Reimbursement request ?",
                type: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, Proceed!",
                confirmButtonColor: "var(--color-primary-dft)",
                closeOnConfirm: true,
                },
                function(isconfirm){
                    if(isconfirm){
                        rpc.query({
                            model: 'employee.reimbursement.details',
                            method: 'reject_reimbursement_data',
                            args: [ids],
                        }).then(function(result) {
                            self.start();
                        });
                    }
                })

        },

        click_init_calendar_icon: function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },

        click_export_approved_reimburse_form: function(event){
            var self = this;
            self.$el.find("#modalExportReimburseData").modal('show');
        },

        click_export_filters_reimburse_form: function(event){
            var self = this;
            self.$el.find("#modalExportReimburseDataFilters").modal('show');
        },

        click_export_filtered_reimburse_data: function(event){
            var self = this;
            var filter_dict = {};
            var selectedStatus = [];
            $('input:checkbox[name=modal_employee_status_group_filter]:checked').each(function(index){
                selectedStatus[index] = $(this).val();
            });
            if(selectedStatus.length > 0){
                filter_dict['status_filter']=selectedStatus;
            }
            filter_dict['payment_type'] = self.$el.find("#modal_reimburse_payment_type").val();
            filter_dict['tax_type'] = self.$el.find("#modal_reimburse_tax_type").val();
            filter_dict['date_filter_applies_on'] = self.$el.find("#modal_reimburse_date_filter_applies").val();
            filter_dict['filter_date'] = self.$el.find("#modal_period_tree_filter").val() || '';
//            console.log("filter_dict", filter_dict);
            self.do_action({
                'type': 'ir.actions.act_url',
                'url': '/download_filtered_reimbursement_data?filter_dict='+JSON.stringify(filter_dict),
                'nodestroy': true,
                'target': 'current',
                'filter_dict': filter_dict,
            });
        },

        click_export_approved_reimburse_data: function(event){
            var self = this;
            var period_id = self.$el.find('#reimburse_export_fiscal_period').val();
            var year_id = self.$el.find('#reimburse_export_fiscal_year').val();
            if((period_id === null || period_id === '') && (year_id === null || year_id === '')){
                $.toast({
                    text: 'Please Select Month/Year or Year',
                    heading: 'Warning',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
            } else if (period_id && year_id){
                $.toast({
                    text: 'Please Select Month/Year or Year',
                    heading: 'Warning',
                    showHideTransition: 'slide',
                    icon: 'error',
                    position: 'top-right',
                    loader: true,
                    stack : 1,
                    hideAfter : 5000,
                    loaderBg: '#FFB91D'
                });
            } else {
                if(period_id){
                    self.do_action({
                        'type': 'ir.actions.act_url',
                        'url': '/download_approved_reimbursement_data?period_id='+period_id,
                        'nodestroy': true,
                        'target': 'current',
                        'period_id': period_id,
                    });
                    self.$el.find("#modalExportReimburseData").modal('hide');
                } else {
                    self.do_action({
                        'type': 'ir.actions.act_url',
                        'url': '/download_approved_reimbursement_fiscal_data?year_id='+year_id,
                        'nodestroy': true,
                        'target': 'current',
                        'period_id': period_id,
                    });
                    self.$el.find("#modalExportReimburseData").modal('hide');
                }
            }
        },

        click_create_reimburse_form: function(event){
            var self = this;
            self.do_action({
                type: 'ir.actions.client',
                tag: 'hr.xploria.employee.reimbursement.popup.view',
                name: 'Add Reimbursement Data',
                target: 'new',
                employeeId: session.is_hrms_employee ? session.employee_id : false,
                reimbursementId: false,
            },{'on_close':function(e){
                self.start();
			}}).then(function(){
                $(".o_technical_modal.show").addClass("reimbursement_modal");
                $(".o_technical_modal.show.reimbursement_modal").find(".modal-dialog").addClass("modal-xl").removeClass("modal-lg");
                $(".reimbursement_modal").find(".o_action").removeClass("o_action");
            });
        },

        destroy: function() {
            $('.headerKeyAttributes').empty();
            sessionStorage.removeItem('admin_filter_data');
            this._super.apply(this, arguments);
        },
    });

    //Reimbursement Employee Popup View Action
    var hrms_employee_reimbursement_popup_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
            this.form_action_id = false;
            this.reimbursementId = options.reimbursementId || false;
            this.employeeId = options.employeeId || false;
            this.deleted_rows = [];
            this.form_status = undefined;
            ajax.rpc("/web/session/get_session_info", {}).then(function(result) {
                session.reimburse_file_limit = result.reimburse_file_limit
            });
        },

        events: {
            'click .evi-calender-alt-2': 'click_init_calendar_icon',
            'blur #customer_gst_number': 'blur_customer_gst_number',
            'click #isgstflexSwitchCheckChecked': 'click_isgstflexSwitchCheckChecked',
            'change .gst_amount': 'change_gst_amount',
            'click .reimbursement_file_a': 'click_reimbursement_file_a',
            'change .reimbursement_file':'change_reimbursement_file',
            'click .delete_reimburse_doc_ul': 'click_delete_reimburse_doc_ul',
            'click .view_reimburse_file img': 'click_view_reimburse_file',
            'click .view_reimburse_file .title': 'click_view_reimburse_file',
            'click .save_reimbursement_data': 'click_save_reimbursement_data',
            'click .submit_reimbursement_data': 'click_submit_reimbursement_data',
            'click .clone_reimbursement': 'click_clone_reimbursement',
            'click .delete_reimbursement': 'click_delete_reimbursement',
            'click #is_rent_switch' : 'click_is_rent_switch',
            'change #tds_amount': 'change_tds_amount',
            'change #total_amount': 'change_total_amount',
            'click .add_new_item' : 'click_add_gst_items',
            'change .item_gst_amount': 'change_item_gst_amount',
            'change .item_total_amount': 'change_item_total_amount',
            'click .delete_gst_item': 'click_delete_gst_item',
            'paste #reimbursement_modal': 'onpaste_reimbursement_modal',

            'click .approve_reimbursement_data': 'click_approve_reimbursement_data',
            'click .reject_reimbursement_data': 'click_reject_reimbursement_data',
        },

        start: function(event){
            var self = this;
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'read_reimbursement_data_by_id',
                args: [{"id": parseInt(self.reimbursementId)}],
            }).then(function(result) {
                var data = result;
                //console.log(data);
                if(data && data[0] && 'status' in data[0]){
                    self.form_status = data[0]['status'];
                }
                self.$el.empty().append(QWeb.render('employee_reimbursement_popup_template', {data: result ? result[0] : [], formatBytes: formatBytes, session: session}));
                self.$el.find(".date-picker").each(function() {
	                $(this).datepicker({
	                    format: 'dd/mm/yyyy',
	                    autoclose: true,
	                    todayBtn: "linked",
	                    maxViewMode: 'years',
	                });
	            });
	            self.$el.find('.gst_amount').trigger('change');
	            self.$el.find('#total_amount').trigger('change');
                self.$el.find('#tds_amount').trigger('change');
                self.$el.find('#gst_items_body').empty();
                if(parseInt(self.reimbursementId)){
                    var row = QWeb.render('item_gst_new_row', {data: data[0]['gst_items_data'], form_status: self.form_status});
                    self.$el.find('#gst_items_body').append(row);
                    self.$el.find('.item_gst_amount').trigger('change');
                } else {
                    var row = QWeb.render('item_gst_new_row', {data: [], form_status: ''});
                    self.$el.find('#gst_items_body').append(row);
                    self.$el.find('.add_new_item').click();
                }
	            if(data){
	                if(data[0]['is_gst_applicable'] == true){
	                    self.$el.find('#isgstflexSwitchCheckChecked').prop('checked', true);
	                    self.click_isgstflexSwitchCheckChecked();
	                } else {
	                    self.$el.find('#isgstflexSwitchCheckChecked').prop('checked', false);
	                    self.click_isgstflexSwitchCheckChecked();
	                }
                    if(data[0]['is_rent'] == true){
	                    self.$el.find('#is_rent_switch').prop('checked', true);
	                    self.click_is_rent_switch();
	                } else {
	                    self.$el.find('#is_rent_switch').prop('checked', false);
	                    self.click_is_rent_switch();
	                }
	            } else {
	                self.$el.find('#isgstflexSwitchCheckChecked').prop('checked', true);
	                self.click_isgstflexSwitchCheckChecked();
	            }
	            if(data && (data[0]['status'] != 'Initiated')){ // && data[0]['status'] != 'Rejected'
	                self.$el.find('input').attr('disabled', true);
	                self.$el.find('textarea').attr('disabled', true);
                    self.$el.find('.add_new_item').attr('disabled', true);
                    self.$el.find('.delete_gst_item').addClass('disabled');
	                if(session.is_admin){
	                    self.$el.find('input[type="file"]').removeAttr("disabled");
	                } else {
	                    self.$el.find('.delete_reimburse_doc_ul').remove();
	                }
	            }
            });
        },

        click_approve_reimbursement_data: function(event){
            var self = this;
            var reimburse_id = self.reimbursementId;
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'approve_reimbursement_data',
                args: [[parseInt(reimburse_id)]],
            }).then(function(result) {
//                $('.reimbursement_modal').modal('hide');
                self.start();
            });
        },

        click_reject_reimbursement_data: function(event){
            var self = this;
            var reimburse_id = self.reimbursementId;
            swal({
                title: "Warning",
                text: "Do you really want to Reject The Reimbursement request ?",
                type: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, Proceed!",
                confirmButtonColor: "var(--color-primary-dft)",
                closeOnConfirm: true,
                },
            function(isconfirm){
                if(isconfirm){
                    rpc.query({
                        model: 'employee.reimbursement.details',
                        method: 'reject_reimbursement_data',
                        args: [[parseInt(reimburse_id)]],
                    }).then(function(result) {
//                        $('.reimbursement_modal').modal('hide');
                        self.start();
                    });
                }
            })
        },

        click_is_rent_switch: function(event){
            var self = this;
            self.$el.find("#cgst_amount").removeClass('border-danger');
            self.$el.find("#sgst_amount").removeClass('border-danger');
            self.$el.find("#igst_amount").removeClass('border-danger');
            self.$el.find("#customer_address").removeClass('border-danger');
            self.$el.find("#customer_name").removeClass('border-danger');
            self.$el.find("#customer_gst_number").removeClass('border-danger');
            self.$el.find(".reimbursement_file_a").removeClass('text-danger');
            self.$el.find("#customer_name").removeClass('border-danger');
            self.$el.find("#description").removeClass('border-danger');
            $('#gst_items_body tr').each(function() {
                var cells = $(this).find(".item_gst_amount").parent('td');
                cells.each(function(){
                    $(this).find('input').removeClass('border-danger');
                });
                cells = $(this).find(".item_description").parent('td');
                cells.each(function(){
                    $(this).find('input').removeClass('border-danger');
                });
            });
        },

        click_init_calendar_icon: function(event){
            $(event.currentTarget).parent('a').siblings('input').focus();
            $(event.currentTarget).parent('a').siblings('input').datepicker('show');
        },

        onpaste_reimbursement_modal: function(event){
            var self = this;
            const items = (event.clipboardData || event.originalEvent.clipboardData).items;
            let blob = null;
            for (let i = 0; i < items.length; i++) {
                blob = items[i].getAsFile();
            }
            if(blob){
                self.change_reimbursement_file(event,blob.name,blob);
            }
        },

        click_delete_gst_item: function(events){
            var self = this;
            if(!($(events.currentTarget).hasClass("disabled"))){
                var item_id = parseInt($(events.currentTarget).closest('tr').attr('id'));
                if (item_id && item_id != NaN && item_id != undefined){
                    self.deleted_rows.push(item_id);
                }
                $(events.currentTarget).closest('tr').remove();
                self.change_item_gst_amount();
                self.change_item_total_amount();
                self.check_is_table_empty();
                //console.log(self.deleted_rows);
            }
        },

        check_is_table_empty: function(events){
            var self = this;
            if($(".reimbursement_line").length < 1){
                var row = QWeb.render('item_gst_new_row', {data:[]});
                self.$el.find('#gst_items_body').append(row);
            }
            else{
                $('.dataTables_empty').parent('tr').remove();
            }
        },

        blur_customer_gst_number: function(event){
            var self = this;
            var gst_number = $(event.currentTarget).val();
            if(gst_number && self.$el.find('#isgstflexSwitchCheckChecked').prop('checked')){
                gst_number = gst_number.trim();
                rpc.query({
                    model: 'company.gst.details',
                    method: 'fetch_company_details',
                    args: [gst_number],
                }).then(function(result) {
                    if(result && result['data_found']){
                        self.$el.find('#customer_name').val(result['company_name']);
                        self.$el.find('#customer_address').val(result['address']);
                    }
                });
            }
        },

        change_item_total_amount: function(events){
            var self = this;
            var item_total_amount = parseFloat(0.0);
            $("#gst_items_body tr").each(function() {
                var temp = $(this).find('.item_total_amount').val().replaceAll(',', '') || '0.00';
                $(this).find('.item_total_amount').val(parseFloat(temp).toLocaleString('en-IN', {minimumFractionDigits: 2}));
                item_total_amount += parseFloat(temp);
            });
            self.$el.find('#total_amount').val(parseFloat(item_total_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
        },

        change_item_gst_amount: function(events){
            //console.log("Im in Change GST...");
            var self = this;
            var total_cgst= 0.0;
            var total_sgst= 0.0;
            var total_igst= 0.0;
            $("#gst_items_body tr").each(function() {
                var cells = $(this).find(".line_gst_data").parent('td');
                var data = [];
                cells.each(function() {
                  if($(this).find('input').val() !== undefined){
                    var val = $(this).find('input').val().replaceAll(',', '') || '0.00';
                    data.push(val);
                    $(this).find('input').val(parseFloat(val).toLocaleString('en-IN', {minimumFractionDigits: 2}));
                  }
                });
                total_cgst = parseFloat(total_cgst) + parseFloat(data[0]);
                total_sgst = parseFloat(total_sgst) + parseFloat(data[1]);
                total_igst = parseFloat(total_igst) + parseFloat(data[2]);
            });
            self.$el.find('#cgst_amount').val(parseFloat(total_cgst).toLocaleString('en-IN', {minimumFractionDigits: 2}));
            self.$el.find('#igst_amount').val(parseFloat(total_igst).toLocaleString('en-IN', {minimumFractionDigits: 2}));
            self.$el.find('#sgst_amount').val(parseFloat(total_sgst).toLocaleString('en-IN', {minimumFractionDigits: 2}));

        },

        click_add_gst_items: function(events){
            var self = this;
            var new_row_data = [{'item_description':false,'item_cgst_amount': 0.0,'item_sgst_amount':0.0,'item_igst_amount':0.0,'item_total_amount':0.0}];
            //console.log(new_row_data);
            var row = QWeb.render('item_gst_new_row', {data:new_row_data, form_status: self.form_status});
            self.$el.find('#gst_items_body').append(row);
            self.check_is_table_empty();
            self.click_isgstflexSwitchCheckChecked();
            self.click_is_rent_switch();
        },

        click_isgstflexSwitchCheckChecked: function(event){
            var self = this;
            var is_gst_applicable = self.$el.find('#isgstflexSwitchCheckChecked').prop('checked');
            if(!is_gst_applicable){
                self.$el.find("#customer_gst_number").attr("disabled", true);
                self.$el.find("#customer_address").attr("disabled", true);
                // self.$el.find("#cgst_amount").attr("disabled", true);
                // self.$el.find("#sgst_amount").attr("disabled", true);
                // self.$el.find("#igst_amount").attr("disabled", true);
                // self.$el.find("#gst_items_body input").attr("disabled", true);
                // self.$el.find(".item_total_amount").removeAttr("disabled");
                // self.$el.find(".item_description").removeAttr("disabled");
                // $('#gst_items_body tr').each(function() {
                //     var cells = $(this).find(".item_gst_amount").parent('td');
                //     cells.each(function(){
                //         $(this).find('input').val('0.00');
                //     });

                // });
            } else {
                self.$el.find("#customer_gst_number").removeAttr('disabled');
                self.$el.find("#customer_address").removeAttr('disabled');
                // self.$el.find("#gst_items_body input").removeAttr("disabled");
                // self.$el.find("#cgst_amount").removeAttr('disabled');
                // self.$el.find("#sgst_amount").removeAttr('disabled');
                // self.$el.find("#igst_amount").removeAttr('disabled');
            }
        },

        change_gst_amount: function(event){
            var self = this;
            self.$el.find("#cgst_amount").removeClass('border-danger');
            self.$el.find("#sgst_amount").removeClass('border-danger');
            self.$el.find("#igst_amount").removeClass('border-danger');
            self.$el.find("#customer_address").removeClass('border-danger');
            self.$el.find("#customer_name").removeClass('border-danger');
            self.$el.find("#customer_gst_number").removeClass('border-danger');
            self.$el.find(".reimbursement_file_a").removeClass('text-danger');
            var sgst_amount = self.$el.find('#sgst_amount').val().replaceAll(',', '') || '0.00';
            var cgst_amount = self.$el.find('#cgst_amount').val().replaceAll(',', '') || '0.00';
            var igst_amount = self.$el.find('#igst_amount').val().replaceAll(',', '') || '0.00';
            var total_amount = self.$el.find('#total_amount').val().replaceAll(',', '') || '0.00';
            self.$el.find('#igst_amount').val(parseFloat(igst_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
            self.$el.find('#cgst_amount').val(parseFloat(cgst_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
            self.$el.find('#sgst_amount').val(parseFloat(sgst_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
            self.$el.find('#total_amount').val(parseFloat(total_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
        },

        change_tds_amount: function(event){
            var self = this;
            var tds_amount = self.$el.find('#tds_amount').val().replaceAll(',', '') || '0.00';
            self.$el.find('#tds_amount').val(parseFloat(tds_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
        },

        change_total_amount: function(event){
            var self = this;
            var total_amount = self.$el.find('#total_amount').val().replaceAll(',', '') || '0.00';
            self.$el.find('#total_amount').val(parseFloat(total_amount).toLocaleString('en-IN', {minimumFractionDigits: 2}));
        },

        click_reimbursement_file_a: function(event){
            var self = this;
            self.$el.find('.reimbursement_file').trigger('click');
        },

        change_reimbursement_file: function(event,fileName=null,file=null){
            var self = this;
            if(!fileName || !file){
                fileName = self.$(event.currentTarget).val().split("\\").pop();
                file = self.$(event.currentTarget).prop('files')[0];
            }
            // console.log(fileName, file);
            self.$el.find('.reimbursement_file_warning').removeClass("text-danger");
            if (fileName && validate_fileupload(fileName)) {
                var reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = function(upload) {
                    if (upload.total <= session.reimburse_file_limit) {
                        var data = {};
                        self.$el.find('.reimbursement_file_warning').removeClass("text-danger");
                        self.$el.find('.reimbursement_file').attr('file', upload.target.result.split(',')[1]);
                        data['file'] = upload.target.result.split(',')[1];
                        self.$el.find('.reimbursement_file').attr('file_name', fileName);
                        data['file_name'] = fileName;
                        self.$el.find('#nonemptyEducationLabel').text(fileName);
                        self.$el.find('.reimbursement_file_div').empty().append(QWeb.render('reimburse_file_template', {doc:data, session: session}));
                    } else {
                        self.$el.find('.reimbursement_file_warning').addClass("text-danger");
                    }
                };
            }
            else{
                self.$el.find('.collegeEducationDocumentFormatSizeWarning').addClass("text-danger");
            }
        },

        click_delete_reimburse_doc_ul: function(event){
            var self = this;
            self.$el.find('.reimbursement_file').attr('file', '');
            self.$el.find('.reimbursement_file').attr('file_name', '');
            self.$el.find('.reimbursement_file').attr('file_size', '');
            self.$el.find('.reimbursement_file_div').empty().append(QWeb.render('reimburse_empty_file', {session: session, formatBytes: formatBytes}));
        },

        click_view_reimburse_file: function(event){
            var self = this;
            var currentEle = $(event.currentTarget).closest('li');
            var data_file = currentEle.attr('file');
            var data_file_name = currentEle.attr('file_name');
            if(typeof data_file !== 'undefined' && data_file !== false){
                if (data_file_name.trim().split('.').at(-1) == 'pdf') {
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').show();
                    $('#modalViewDoc .embed_data_exp_doc').attr('src', 'data:application/pdf;base64,' + data_file);
                    $('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').hide();
                    $('#modalViewDoc .embed_data_exp_img').show();
                    $('#modalViewDoc .embed_data_exp_img').attr('src', 'data:image/jpeg;base64,' + data_file);
                }
            } else {
                var id = currentEle.attr('reimburse_id');
                var model = currentEle.attr('model');
                var field = currentEle.attr('field');
                if (data_file_name.trim().split('.').at(-1) == 'pdf') {
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').show();
                    $('#modalViewDoc .embed_data_exp_doc').attr('src', session['web.base.url']+'/web/static/lib/pdfjs/web/viewer.html?file=/doc/content/' + model + '/' + id + '/' + field);
                    $('#modalViewDoc .embed_data_exp_img').hide();
                } else {
                    $('#modalViewDoc').modal('show');
                    $('#modalViewDoc').css('z-index',9999);
                    $('#modalViewDoc .embed_data_exp_doc').hide();
                    $('#modalViewDoc .embed_data_exp_img').show();
                    $('#modalViewDoc .embed_data_exp_img').attr('src', session['web.base.url']+'/doc/content/'+ model + '/' + id + '/' + field);
                }
            }
        },

        click_save_reimbursement_data: function(event){
            var self = this;
            var form_data = self.get_form_data(event, 'save');
            if(form_data != false){
                rpc.query({
                    model: 'employee.reimbursement.details',
                    method: 'save_reimbursement_data',
                    args: [form_data],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: "Saved Successfully",
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        hideAfter : 3000,
                        stack : 1,
                        loaderBg: '#FFB91D'
                    });
//                    $('.reimbursement_modal').modal('hide');
                    self.reimbursementId = result;
                    self.start();
                });
            }
        },

        click_submit_reimbursement_data: function(event){
            var self = this;
            var form_data = self.get_form_data(event, 'submit');
            if(form_data != false){
                form_data['status'] = 'Submitted'
                rpc.query({
                    model: 'employee.reimbursement.details',
                    method: 'save_reimbursement_data',
                    args: [form_data],
                }).then(function(result) {
                    $.toast({
                        heading: 'Success',
                        text: "Submitted Successfully",
                        showHideTransition: 'slide',
                        icon: 'success',
                        position: 'top-right',
                        loader: true,
                        hideAfter : 3000,
                        stack : 1,
                        loaderBg: '#FFB91D'
                    });
                    $('.reimbursement_modal').modal('hide');
                });
            }
        },

        click_clone_reimbursement: function(event){
            var self = this;
            var reimburse_id = parseInt(self.reimbursementId);
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'clone_reimbursement_data',
                args: [[reimburse_id]],
            }).then(function(result) {
                $('.reimbursement_modal').modal('hide');
            });
        },

        click_delete_reimbursement: function(event){
            var self = this;
            var reimburse_id = parseInt(self.reimbursementId);
            swal({
                title: "Warning",
                text: "Do you really want to delete the Reimbursement requests ?",
                type: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, Proceed!",
                confirmButtonColor: "var(--color-primary-dft)",
                closeOnConfirm: true,
                },
                function(isconfirm){
                    if(isconfirm){
                        rpc.query({
                            model: 'employee.reimbursement.details',
                            method: 'delete_reimbursement_data',
                            args: [reimburse_id],
                        }).then(function(result) {
                            $('.reimbursement_modal').modal('hide');
                        });
                    }
                }
            );
        },

        get_form_data: function(event,action){
            var self = this;
            var data = {};
            var error_message = '';
            var validation_flag = true;
            var message = '';
            data['id'] = self.reimbursementId;
            if(self.employeeId)
                data['employee_id'] = self.employeeId;
            data['bill_number'] = self.$el.find("#bill_number").val();
            data['invoice_date'] = self.$el.find("#invoice_date").val();
            data['is_gst_applicable'] = self.$el.find("#isgstflexSwitchCheckChecked").prop('checked');
            data['customer_gst_number'] = self.$el.find("#customer_gst_number").val();
            data['customer_name'] = self.$el.find("#customer_name").val();
            data['customer_address'] = self.$el.find("#customer_address").val();
            data['description'] = self.$el.find("#description").val();
            data['cgst_amount'] = self.$el.find("#cgst_amount").val().replaceAll(',', '') || '0.00';
            data['sgst_amount'] = self.$el.find("#sgst_amount").val().replaceAll(',', '') || '0.00';
            data['igst_amount'] = self.$el.find("#igst_amount").val().replaceAll(',', '') || '0.00';
            data['total_amount'] = self.$el.find("#total_amount").val().replaceAll(',', '') || '0.00';
            data['tds_amount'] = self.$el.find("#tds_amount").val().replaceAll(',', '') || '0.00';
            data['bill_attachment_file_name'] = self.$el.find(".view_reimburse_file").attr('file_name');
            data['is_rent'] = self.$el.find("#is_rent_switch").prop('checked');
            data['deleted_rows'] = self.deleted_rows;
            data['items_data'] = [];
            if(data['is_rent'] != true)
                data['is_rent'] = false;

            if(data['bill_attachment_file_name'])
                data['bill_attachment_file'] = self.$el.find(".view_reimburse_file").attr('file');
            if(!data['invoice_date'] || data['invoice_date'] == undefined){
                validation_flag = false;
                self.$el.find("#invoice_date").addClass('border-danger');
                error_message += '<li>Please Enter Invoice Date</li>';
            } else {
                self.$el.find("#invoice_date").removeClass('border-danger');
            }
            if((!data['description'] || data['description'] == undefined)&&!data['is_rent']){
                validation_flag = false;
                self.$el.find("#description").addClass('border-danger');
                error_message += '<li>Please Enter Description</li>';
            } else {
                self.$el.find("#description").removeClass('border-danger');
            }
            if((!data['customer_name'] ||  data['customer_name'] == undefined)&&!data['is_rent']){
                validation_flag = false;
                self.$el.find("#customer_name").addClass('border-danger');
                error_message += '<li>Please Enter Customer Name</li>';
            } else {
                self.$el.find("#customer_name").removeClass('border-danger');
            }
            if((data['is_gst_applicable'])&&!data['is_rent']){
                if(!data['customer_gst_number'] ||  data['customer_gst_number'] == undefined){
                    validation_flag = false;
                    self.$el.find("#customer_gst_number").addClass('border-danger');
                    error_message += '<li>Please Enter Customer GST Number</li>';
                } else {
                    self.$el.find("#customer_gst_number").removeClass('border-danger');
                }
                if(!data['customer_name'] ||  data['customer_name'] == undefined){
                    validation_flag = false;
                    self.$el.find("#customer_name").addClass('border-danger');
                    error_message += '<li>Please Enter Customer Name</li>';
                } else {
                    self.$el.find("#customer_name").removeClass('border-danger');
                }
                if(!data['customer_address'] ||  data['customer_address'] == undefined){
                    validation_flag = false;
                    self.$el.find("#customer_address").addClass('border-danger');
                    error_message += '<li>Please Enter Customer Address</li>';
                } else {
                    self.$el.find("#customer_address").removeClass('border-danger');
                }
                if(!data['bill_attachment_file_name'] || data['bill_attachment_file_name'] == undefined){
                    validation_flag = false;
                    self.$el.find(".reimbursement_file_a").addClass('text-danger');
                    error_message += '<li>Please Upload Attachment</li>';
                } else {
                    self.$el.find(".reimbursement_file_a").removeClass('text-danger');
                }
            } else {
                self.$el.find("#cgst_amount").removeClass('border-danger');
                self.$el.find("#sgst_amount").removeClass('border-danger');
                self.$el.find("#igst_amount").removeClass('border-danger');
                self.$el.find("#customer_address").removeClass('border-danger');
                self.$el.find("#customer_gst_number").removeClass('border-danger');
                self.$el.find(".reimbursement_file_a").removeClass('text-danger');
            }

            //console.log($(".reimbursement_line").length);
            //console.log(action);
            if($(".reimbursement_line").length < 1 && action == 'submit'){
                validation_flag = false;
                error_message += '<li>Need 1 or More Reimbursement Lines</li>';
            }
            else if($(".reimbursement_line").length >= 1){
                $("#gst_items_body tr").each(function(){
                    var cells = $(this).find(".line_gst_data").parent('td');
                    var item_data = [];
                    var cell = [];
                    var item_description = $(this).find(".item_description").val();

                    $(this).find('td .item_description').removeClass('border-danger');
                    cells.each(function() {
                        if(($(this).find('input').val())!==undefined){
                            cell.push($(this));
                            item_data.push(parseFloat($(this).find('input').val().replaceAll(',', '') || '0.00'));
                        }
                        $(this).find('input').removeClass('border-danger')
                    });

                    if(!data['is_rent'] && data['is_gst_applicable']){
                        if((item_data[0] != 0 || item_data[1] != 0) && item_data[2] != 0){
                            error_message += '<li>IGST is Not Applicable when CGST or SGST is Available</li>';
                            validation_flag = false;
                            cell[1].find('input').addClass('border-danger');
                            cell[0].find('input').addClass('border-danger');
                            cell[2].find('input').addClass('border-danger');
                        }
                        else if(item_data[0] == 0 && item_data[1] == 0 && item_data[2] == 0){
                            error_message += '<li>Please Enter the Tax Details</li>';
                            validation_flag = false;
                            cell[1].find('input').addClass('border-danger');
                            cell[2].find('input').addClass('border-danger');
                            cell[0].find('input').addClass('border-danger');
                        }
                        else if((item_data[0] == 0 || item_data[1] == 0) && item_data[2] ==0){
                            error_message += '<li>Please Enter the Tax Details</li>';
                            validation_flag = false;
                            if(item_data[0] == 0){
                                cell[0].find('input').addClass('border-danger');
                            }
                            if(item_data[1] == 0){
                                cell[1].find('input').addClass('border-danger');
                            }
                        }

                        var item_total_amount = $(this).find('td .item_total_amount').val();
                        if(item_total_amount == ''  || item_total_amount == undefined || parseFloat(item_total_amount) == 0.0){
                            validation_flag = false;
                            error_message += '<li>Enter Total Amount For The Lines</li>';
                            $(this).find("td .item_total_amount").addClass('border-danger');
                        }
                    }
                    if(!data['is_rent']){
                        if(item_description == ''  || item_description == undefined){
                            validation_flag = false;
                            error_message += '<li>Enter Description For The Lines</li>';
                            $(this).find("td .item_description").addClass('border-danger');
                        }
                    }

                    if($(this).attr('id')){
                        data['items_data'].push({'id': $(this).attr('id'), 'item_description': item_description,'item_cgst_amount' : item_data[0],'item_sgst_amount': item_data[1],'item_igst_amount': item_data[2],'item_total_amount': item_data[3]});
                    }
                    else{
                        data['items_data'].push({'item_cgst_amount' : item_data[0], 'item_description': item_description,'item_sgst_amount': item_data[1],'item_igst_amount': item_data[2],'item_total_amount': item_data[3]});
                    }
                });
            }
            error_message += message;

            if(validation_flag)
                return data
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
                return false
            }
        },
    });

    //Reimbursement Approval View Action
    var hrms_employee_reimbursement_approval_view_action = AbstractAction.extend({
        init: function(parent, options) {
            var self = this;
            self._super(parent, options);
        },

        events: {
            'click .approve_reimburse_row': 'click_approve_reimburse_row',
            'click .reject_reimburse_row': 'click_reject_reimburse_row',
            'click .chk': 'click_chk',
            'click .check_all': 'check_all',
            'click .approve_reimburse_approval_template': 'click_approve_reimburse_form',
            'click .reject_reimburse_approval_template': 'click_reject_reimburse_form',
        },

        start: function(event){
            var self = this;
            self.$el.empty();
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'read_submitted_reimbursement_data',
                args: [],
            }).then(function(result) {
                var data = result;
                self.$el.empty().append(QWeb.render('employee_reimbursement_approval_tree_template', {data: result, formatBytes: formatBytes, session: session}));
                $('.employee_reimbursements_approval_view_header').hide();
            });
        },

        click_approve_reimburse_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'approve_reimbursement_data',
                args: [ids],
            }).then(function(result) {
                self.start();
            });
        },

        click_reject_reimburse_form: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            swal({
                title: "Warning",
                text: "Do you really want to Reject The Selected Reimbursement requests ?",
                type: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, Proceed!",
                confirmButtonColor: "var(--color-primary-dft)",
                closeOnConfirm: true,
                },
                function(isconfirm){
                    if(isconfirm){
                        rpc.query({
                            model: 'employee.reimbursement.details',
                            method: 'reject_reimbursement_data',
                            args: [ids],
                        }).then(function(result) {
                            self.start();
                        });
                    }
                })
        },

        get_selected_ids: function(){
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

        check_all: function(event){
            var self = this;
            var check=$('.check_all').prop('checked');
            $('.chk').prop('checked', check);
            var ids = self.get_selected_ids();
            console.log(ids);
            if(ids.length > 0){
                $('.employee_reimbursements_approval_view_header').show();
            } else {
                $('.employee_reimbursements_approval_view_header').hide();
            }
        },

        click_chk: function(event){
            var self = this;
            var ids = self.get_selected_ids();
            console.log(ids);
            if(ids.length > 0){
                $('.employee_reimbursements_approval_view_header').show();
            } else {
                $('.employee_reimbursements_approval_view_header').hide();
            }
        },

        click_approve_reimburse_row: function(event){
            var self = this;
            var reimburse_id = $(event.currentTarget).closest('tr').attr('data_id');
            rpc.query({
                model: 'employee.reimbursement.details',
                method: 'approve_reimbursement_data',
                args: [[parseInt(reimburse_id)]],
            }).then(function(result) {
                $('.reimbursement_approval_modal').modal('hide');
            });
        },

        click_reject_reimburse_row: function(event){
            var self = this;
            var reimburse_id = $(event.currentTarget).closest('tr').attr('data_id');
            swal({
                title: "Warning",
                text: "Do you really want to Reject The Reimbursement request ?",
                type: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, Proceed!",
                confirmButtonColor: "var(--color-primary-dft)",
                closeOnConfirm: true,
                },
            function(isconfirm){
                if(isconfirm){
                    rpc.query({
                        model: 'employee.reimbursement.details',
                        method: 'reject_reimbursement_data',
                        args: [[parseInt(reimburse_id)]],
                    }).then(function(result) {
                        $('.reimbursement_approval_modal').modal('hide');
                    });
                }
            })
        },
    });

    // Add Extended Action to Core Registry
    core.action_registry.add('hr.xploria.employee.reimbursement.tree.view', hrms_employee_reimbursement_tree_view_action);
    core.action_registry.add('hr.xploria.employee.reimbursement.popup.view', hrms_employee_reimbursement_popup_view_action);
    core.action_registry.add('hr.xploria.employee.reimbursement.approval.view', hrms_employee_reimbursement_approval_view_action);


});